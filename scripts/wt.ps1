param(
    [Parameter(Position = 0)]
    [ValidateSet("new", "list", "sync", "clean", "help")]
    [string]$Action = "help",

    [Parameter(Position = 1)]
    [string]$Name = "",

    [ValidateSet("feat", "fix", "chore", "docs")]
    [string]$Prefix = "feat",

    [int]$Port = 0,

    [switch]$Force,

    [switch]$DeleteRemote
)

$ErrorActionPreference = "Stop"

function Get-MainRepoRoot {
    $commonDir = (& git rev-parse --git-common-dir 2>$null)
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($commonDir)) {
        Write-Host "[错误] 当前目录不是 Git 仓库，请在项目目录内运行。" -ForegroundColor Red
        exit 1
    }
    $resolved = (Resolve-Path $commonDir.Trim()).Path
    return (Split-Path -Parent $resolved)
}

function Get-WorktreeBaseDir {
    param([string]$MainRoot)
    $parent = Split-Path -Parent $MainRoot
    $repoName = Split-Path -Leaf $MainRoot
    return (Join-Path $parent ("{0}-wt" -f $repoName))
}

function Normalize-WinPath {
    param([string]$P)
    if ([string]::IsNullOrWhiteSpace($P)) { return "" }
    return (($P -replace '/', '\').TrimEnd('\').ToLowerInvariant())
}

function Get-DirtyStatusLines {
    param([string]$RepoPath)
    $lines = (& git -C $RepoPath status --short 2>$null)
    if (-not $lines) { return @() }
    return @($lines | Where-Object { $_ -and ($_ -notmatch '^\?\?\s+\.wt-port$') })
}

function Get-WorktreeEntries {
    param([string]$MainRoot)
    $lines = (& git -C $MainRoot worktree list --porcelain 2>$null)
    if ($LASTEXITCODE -ne 0) {
        return @()
    }
    $entries = @()
    $current = $null
    foreach ($line in $lines) {
        if ([string]::IsNullOrWhiteSpace($line)) {
            if ($null -ne $current) {
                $entries += $current
                $current = $null
            }
            continue
        }
        if ($line -match '^worktree\s+(.+)$') {
            if ($null -ne $current) {
                $entries += $current
            }
            $current = [PSCustomObject]@{
                Path     = $Matches[1].Trim()
                Branch   = ""
                Detached = $false
            }
        } elseif ($null -ne $current -and $line -match '^branch\s+refs/heads/(.+)$') {
            $current.Branch = $Matches[1].Trim()
        } elseif ($null -ne $current -and $line -eq 'detached') {
            $current.Detached = $true
        }
    }
    if ($null -ne $current) {
        $entries += $current
    }
    return $entries
}

function Get-UsedPorts {
    param([array]$Worktrees)
    $used = New-Object 'System.Collections.Generic.HashSet[int]'
    [void]$used.Add(8000)

    foreach ($wt in $Worktrees) {
        $portFile = Join-Path $wt.Path ".wt-port"
        if (Test-Path $portFile) {
            $raw = (Get-Content -Path $portFile -Raw -ErrorAction SilentlyContinue)
            if ($raw) {
                $parsed = 0
                if ([int]::TryParse($raw.Trim(), [ref]$parsed)) {
                    [void]$used.Add($parsed)
                }
            }
        }
    }

    try {
        $listeners = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue
        foreach ($conn in $listeners) {
            if ($conn.LocalPort -ge 8000 -and $conn.LocalPort -le 8099) {
                [void]$used.Add([int]$conn.LocalPort)
            }
        }
    } catch {
        # Fallback silently if Get-NetTCPConnection is unavailable
    }

    return $used
}

function Get-FreePreviewPort {
    param([array]$Worktrees, [int]$RequestedPort)
    if ($RequestedPort -gt 0) {
        return $RequestedPort
    }
    $used = Get-UsedPorts -Worktrees $Worktrees
    for ($p = 8001; $p -le 8099; $p++) {
        if (-not $used.Contains($p)) {
            return $p
        }
    }
    return 8100
}

function Show-Help {
    Write-Host ""
    Write-Host "天资 · 多 AI / 多分支 Worktree 隔离助手 (scripts/wt.ps1)" -ForegroundColor Cyan
    Write-Host "---------------------------------------------------------"
    Write-Host "常用命令："
    Write-Host "  .\scripts\wt.ps1 new <任务名> [-Prefix feat|fix] [-Port 8001]"
    Write-Host "      基于最新 origin/main 创建独立目录与分支，自动分配专属预览端口"
    Write-Host "      示例：.\scripts\wt.ps1 new todos-ui"
    Write-Host "      示例：.\scripts\wt.ps1 new kb-scroll -Prefix fix"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 list"
    Write-Host "      查看全部工作区、分支名、分配端口、改动状态与待归档交接单"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 sync [任务名]"
    Write-Host "      在功能分支上拉取最新 origin/main 并执行 rebase 保持同步"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 clean <任务名或分支名> [-Force] [-DeleteRemote]"
    Write-Host "      合入 main 后清理已完成的 worktree 目录与本地分支（加 -DeleteRemote 同时删远程分支）"
    Write-Host ""
    Write-Host "标准协作流："
    Write-Host "  1. 新建工作区：.\scripts\wt.ps1 new todos-ui"
    Write-Host "  2. 让新 AI / 新对话打开生成的独立目录（AI 会自动读取 AGENTS.md 进入分支隔离模式）"
    Write-Host "  3. 预览满意后，回主目录 (main) 对话里说：合并 feat/todos-ui"
    Write-Host "  4. 上线完成后清理：.\scripts\wt.ps1 clean todos-ui"
    Write-Host ""
}

function Invoke-NewWorktree {
    param([string]$MainRoot)
    if ([string]::IsNullOrWhiteSpace($Name)) {
        Write-Host "[错误] 请提供任务名，例如：.\scripts\wt.ps1 new todos-ui" -ForegroundColor Red
        exit 1
    }

    $trimmed = $Name.Trim().Trim("/")
    if ($trimmed -notmatch '^[a-zA-Z0-9][a-zA-Z0-9._/-]*$') {
        Write-Host "[错误] 任务名仅支持英文字母、数字、短横线(-)、下划线(_)与斜杠(/)，例如：todos-ui 或 fix/kb-scroll" -ForegroundColor Red
        exit 1
    }

    if ($trimmed.Contains("/")) {
        $branchName = $trimmed
        $dirSlug = ($trimmed -replace '[^a-zA-Z0-9._-]', '-')
    } else {
        $branchName = "{0}/{1}" -f $Prefix, $trimmed
        $dirSlug = $trimmed
    }

    if ($branchName -eq "main" -or $branchName -eq "master") {
        Write-Host "[错误] 不能为 main 创建新的并行 worktree。" -ForegroundColor Red
        exit 1
    }

    $baseDir = Get-WorktreeBaseDir -MainRoot $MainRoot
    if (-not (Test-Path $baseDir)) {
        New-Item -ItemType Directory -Path $baseDir -Force | Out-Null
    }
    $targetDir = Join-Path $baseDir $dirSlug
    if (Test-Path $targetDir) {
        Write-Host "[错误] 目标目录已存在：$targetDir" -ForegroundColor Red
        Write-Host "       请运行 .\scripts\wt.ps1 list 查看现有工作区，或换一个任务名。" -ForegroundColor Yellow
        exit 1
    }

    Write-Host "[1/3] 正在拉取远程最新代码 (git fetch origin)..." -ForegroundColor Cyan
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    & git -C $MainRoot fetch origin --prune 2>&1 | ForEach-Object { Write-Host $_ }
    $fetchExit = $LASTEXITCODE
    $ErrorActionPreference = $prevPref
    if ($fetchExit -ne 0) {
        Write-Host "[提示] 远程拉取未成功（网络波动或离线），将基于本地最新主干创建工作区。" -ForegroundColor Yellow
    }

    $baseRef = "main"
    & git -C $MainRoot show-ref --verify --quiet "refs/remotes/origin/main"
    if ($LASTEXITCODE -eq 0 -and $fetchExit -eq 0) {
        $baseRef = "origin/main"
    }

    $worktrees = Get-WorktreeEntries -MainRoot $MainRoot
    $assignedPort = Get-FreePreviewPort -Worktrees $worktrees -RequestedPort $Port

    Write-Host "[2/3] 正在创建独立 Worktree 与分支 $branchName ..." -ForegroundColor Cyan
    & git -C $MainRoot show-ref --verify --quiet ("refs/heads/{0}" -f $branchName)
    $localExists = ($LASTEXITCODE -eq 0)

    & git -C $MainRoot show-ref --verify --quiet ("refs/remotes/origin/{0}" -f $branchName)
    $remoteExists = ($LASTEXITCODE -eq 0)

    if ($localExists) {
        & git -C $MainRoot worktree add $targetDir $branchName
    } elseif ($remoteExists) {
        & git -C $MainRoot worktree add --track -b $branchName $targetDir ("origin/{0}" -f $branchName)
    } else {
        # Use --no-track so the feature branch NEVER tracks origin/main (prevents accidental bare git push to main)
        & git -C $MainRoot worktree add --no-track -b $branchName $targetDir $baseRef
    }

    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] 创建 worktree 失败，请检查上方 Git 报错信息。" -ForegroundColor Red
        exit 1
    }

    Write-Host "[3/3] 正在写入专属预览端口 (.wt-port = $assignedPort)..." -ForegroundColor Cyan
    Set-Content -Path (Join-Path $targetDir ".wt-port") -Value $assignedPort -Encoding Ascii

    Write-Host ""
    Write-Host "================ 并行工作区已就绪 ================" -ForegroundColor Green
    Write-Host ("工作区目录 : {0}" -f $targetDir)
    Write-Host ("独立分支   : {0} (基于 {1})" -f $branchName, $baseRef)
    Write-Host ("专属端口   : {0}  ->  http://127.0.0.1:{0}/" -f $assignedPort)
    Write-Host ("预览命令   : python -m http.server {0}" -f $assignedPort)
    Write-Host "--------------------------------------------------"
    Write-Host "下一步操作："
    Write-Host "  1. 用任意 AI（或新对话）直接打开上面的「工作区目录」开始改需求（无需再贴防冲突提示词）。"
    Write-Host ("  2. 预览满意后，回到主目录 (main) 的对话里说：合并 {0}" -f $branchName)
    Write-Host ("  3. 上线后如需清理该目录，运行：.\scripts\wt.ps1 clean {0}" -f $dirSlug)
    Write-Host "==================================================" -ForegroundColor Green
    Write-Host ""
}

function Invoke-ListWorktrees {
    param([string]$MainRoot)
    $worktrees = Get-WorktreeEntries -MainRoot $MainRoot
    if ($worktrees.Count -eq 0) {
        Write-Host "未找到任何 worktree。" -ForegroundColor Yellow
        return
    }

    Write-Host ""
    Write-Host "当前活跃 Worktree 列表：" -ForegroundColor Cyan
    Write-Host ("{0,-24} {1,-7} {2,-10} {3,-10} {4}" -f "分支", "端口", "状态", "交接单", "目录")
    Write-Host ("-" * 96)

    foreach ($wt in $worktrees) {
        $branchLabel = if ($wt.Branch) { $wt.Branch } elseif ($wt.Detached) { "(detached)" } else { "(unknown)" }
        $portLabel = if ($wt.Branch -eq "main") { "8000" } else { "-" }
        $portFile = Join-Path $wt.Path ".wt-port"
        if (Test-Path $portFile) {
            $rawPort = (Get-Content -Path $portFile -Raw -ErrorAction SilentlyContinue)
            if ($rawPort) { $portLabel = $rawPort.Trim() }
        }

        $statusLines = Get-DirtyStatusLines -RepoPath $wt.Path
        $dirtyLabel = if ($statusLines.Count -gt 0) { "有改动" } else { "干净" }

        $handoffLabel = "-"
        if ($wt.Branch -and $wt.Branch -ne "main") {
            $slug = ($wt.Branch -replace '/', '-')
            $handoffPath = Join-Path $wt.Path ("docs\pending\{0}.md" -f $slug)
            if (Test-Path $handoffPath) {
                $handoffLabel = "已写"
            }
        }

        Write-Host ("{0,-24} {1,-7} {2,-10} {3,-10} {4}" -f $branchLabel, $portLabel, $dirtyLabel, $handoffLabel, $wt.Path)
    }
    Write-Host ""
}

function Find-WorktreeMatch {
    param([array]$Worktrees, [string]$MainRoot, [string]$Query)
    $normMain = Normalize-WinPath -P ((Resolve-Path $MainRoot).Path)
    foreach ($wt in $Worktrees) {
        $normPath = Normalize-WinPath -P $wt.Path
        if ($normPath -eq $normMain) { continue }
        $leaf = Split-Path -Leaf $wt.Path
        if ($leaf -eq $Query -or $wt.Branch -eq $Query -or $wt.Branch -eq ("feat/{0}" -f $Query) -or $wt.Branch -eq ("fix/{0}" -f $Query) -or $wt.Branch -eq ("chore/{0}" -f $Query)) {
            return $wt
        }
    }
    return $null
}

function Invoke-SyncWorktree {
    param([string]$MainRoot)
    $targetPath = (Get-Location).Path
    if (-not [string]::IsNullOrWhiteSpace($Name)) {
        $worktrees = Get-WorktreeEntries -MainRoot $MainRoot
        $matched = Find-WorktreeMatch -Worktrees $worktrees -MainRoot $MainRoot -Query $Name.Trim()
        if ($null -eq $matched) {
            Write-Host "[错误] 未找到匹配的工作区：$Name。请运行 .\scripts\wt.ps1 list 查看。" -ForegroundColor Red
            exit 1
        }
        $targetPath = $matched.Path
    }

    $currentBranch = (& git -C $targetPath branch --show-current 2>$null).Trim()
    $dirty = Get-DirtyStatusLines -RepoPath $targetPath
    if ($dirty.Count -gt 0) {
        Write-Host "[错误] 目录 $targetPath 存在未提交改动，请先提交或暂存后再同步。" -ForegroundColor Red
        exit 1
    }

    Write-Host "正在拉取远程更新 (git fetch origin)..." -ForegroundColor Cyan
    & git -C $targetPath fetch origin --prune
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] git fetch origin 失败，请检查网络连接。" -ForegroundColor Red
        exit 1
    }

    if ($currentBranch -eq "main") {
        Write-Host "当前在 main 分支，执行 fast-forward 拉取..." -ForegroundColor Cyan
        & git -C $targetPath pull --ff-only origin main
    } else {
        Write-Host "正在将分支 $currentBranch 变基同步到最新 origin/main ..." -ForegroundColor Cyan
        & git -C $targetPath rebase origin/main
    }

    if ($LASTEXITCODE -ne 0) {
        Write-Host "[提示] 同步过程中遇到冲突，请解决冲突后运行 git rebase --continue（或 git rebase --abort 取消）。" -ForegroundColor Yellow
        exit 1
    }
    Write-Host "[完成] 分支 $currentBranch 已与最新 origin/main 同步。" -ForegroundColor Green
}

function Invoke-CleanWorktree {
    param([string]$MainRoot)
    if ([string]::IsNullOrWhiteSpace($Name)) {
        Write-Host "[错误] 请指定要清理的任务名或分支名，例如：.\scripts\wt.ps1 clean todos-ui" -ForegroundColor Red
        exit 1
    }

    $query = $Name.Trim()
    if ($query -eq "main" -or $query -eq "master") {
        Write-Host "[错误] 禁止清理主干分支 main。" -ForegroundColor Red
        exit 1
    }

    $worktrees = Get-WorktreeEntries -MainRoot $MainRoot
    $matched = Find-WorktreeMatch -Worktrees $worktrees -MainRoot $MainRoot -Query $query
    if ($null -eq $matched) {
        Write-Host "[错误] 未找到匹配的工作区：$query。请运行 .\scripts\wt.ps1 list 查看。" -ForegroundColor Red
        exit 1
    }

    $curDir = Normalize-WinPath -P ((Get-Location).Path)
    $targetNorm = Normalize-WinPath -P $matched.Path
    if ($curDir -eq $targetNorm -or $curDir.StartsWith($targetNorm + "\")) {
        Write-Host "[错误] 当前终端正位于待删除目录内，请先 cd 回主目录 $MainRoot 再运行 clean。" -ForegroundColor Red
        exit 1
    }

    $dirty = Get-DirtyStatusLines -RepoPath $matched.Path
    if ($dirty.Count -gt 0 -and -not $Force) {
        Write-Host "[错误] 工作区仍有未提交改动：$($matched.Path)" -ForegroundColor Red
        Write-Host "       若确认丢弃改动并强制清理，请追加 -Force。" -ForegroundColor Yellow
        exit 1
    }

    if ($matched.Branch -and -not $Force) {
        & git -C $MainRoot merge-base --is-ancestor $matched.Branch main 2>$null
        $isMerged = ($LASTEXITCODE -eq 0)
        if (-not $isMerged) {
            Write-Host "[警告] 分支 $($matched.Branch) 尚未合并到 main（或使用了 Squash 合并）。" -ForegroundColor Yellow
            Write-Host "       请先确认已完成上线；如确认要删除，请重新运行并加上 -Force：" -ForegroundColor Yellow
            Write-Host ("       .\scripts\wt.ps1 clean {0} -Force" -f $query) -ForegroundColor Yellow
            exit 1
        }
    }

    Write-Host "正在移除 worktree：$($matched.Path) ..." -ForegroundColor Cyan
    $portFile = Join-Path $matched.Path ".wt-port"
    if (Test-Path $portFile) {
        Remove-Item -Path $portFile -Force -ErrorAction SilentlyContinue
    }
    if ($Force) {
        & git -C $MainRoot worktree remove --force $matched.Path
    } else {
        & git -C $MainRoot worktree remove $matched.Path
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] 移除 worktree 失败（可能有终端或编辑器正占用该目录，关闭后再试）。" -ForegroundColor Red
        exit 1
    }

    & git -C $MainRoot worktree prune

    if ($matched.Branch) {
        Write-Host "正在删除本地分支：$($matched.Branch) ..." -ForegroundColor Cyan
        if ($Force) {
            & git -C $MainRoot branch -D $matched.Branch
        } else {
            & git -C $MainRoot branch -d $matched.Branch
        }

        if ($DeleteRemote) {
            Write-Host "正在删除远程分支：origin/$($matched.Branch) ..." -ForegroundColor Cyan
            & git -C $MainRoot push origin --delete $matched.Branch
        }
    }

    Write-Host "[完成] 已清理工作区与分支：$($matched.Branch)" -ForegroundColor Green
}

switch ($Action) {
    "help" {
        Show-Help
    }
    "new" {
        $mainRoot = Get-MainRepoRoot
        Invoke-NewWorktree -MainRoot $mainRoot
    }
    "list" {
        $mainRoot = Get-MainRepoRoot
        Invoke-ListWorktrees -MainRoot $mainRoot
    }
    "sync" {
        $mainRoot = Get-MainRepoRoot
        Invoke-SyncWorktree -MainRoot $mainRoot
    }
    "clean" {
        $mainRoot = Get-MainRepoRoot
        Invoke-CleanWorktree -MainRoot $mainRoot
    }
}
