param(
    [Parameter(Position = 0)]
    [ValidateSet("new", "list", "sync", "clean", "lock", "unlock", "help")]
    [string]$Action = "help",

    [Parameter(Position = 1)]
    [string]$Name = "",

    [ValidateSet("feat", "fix", "chore", "docs")]
    [string]$Prefix = "feat",

    [int]$Port = 0,

    [string]$Branch = "",

    [switch]$External,

    [switch]$Force,

    [switch]$DeleteRemote
)

$ErrorActionPreference = "Stop"

function Get-GitCommonDir {
    $commonDir = (& git rev-parse --git-common-dir 2>$null)
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($commonDir)) {
        Write-Host "[错误] 当前目录不是 Git 仓库，请在项目目录内运行。" -ForegroundColor Red
        exit 1
    }
    return (Resolve-Path $commonDir.Trim()).Path
}

function Get-MainRepoRoot {
    $resolved = Get-GitCommonDir
    return (Split-Path -Parent $resolved)
}

function Get-WorktreeBaseDir {
    param([string]$MainRoot, [switch]$UseExternal)
    if ($UseExternal) {
        $parent = Split-Path -Parent $MainRoot
        $repoName = Split-Path -Leaf $MainRoot
        return (Join-Path $parent ("{0}-wt" -f $repoName))
    }
    return (Join-Path $MainRoot ".worktrees")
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
    return @($lines | Where-Object {
        $_ -and
        ($_ -notmatch '^\?\?\s+\.wt-port$') -and
        ($_ -notmatch '^\?\?\s+\.wt-meta\.json$') -and
        ($_ -notmatch '^\?\?\s+\.worktrees/?')
    })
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

function Acquire-AtomicFileLock {
    param(
        [string]$LockPath,
        [string]$Content,
        [int]$RetryMs = 0
    )
    $deadline = (Get-Date).AddMilliseconds($RetryMs)
    while ($true) {
        try {
            $fs = [System.IO.File]::Open($LockPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
            try {
                $bytes = [System.Text.Encoding]::UTF8.GetBytes($Content)
                $fs.Write($bytes, 0, $bytes.Length)
            } finally {
                $fs.Close()
            }
            return $true
        } catch [System.IO.IOException] {
            if ((Get-Date) -ge $deadline) {
                return $false
            }
            Start-Sleep -Milliseconds 120
        }
    }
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

function New-ShortRandomSuffix {
    return ([Guid]::NewGuid().ToString("N").Substring(0, 4))
}

function Show-Help {
    Write-Host ""
    Write-Host "天资 · 多 AI / 多对话 Worktree 隔离与合并锁助手 (scripts/wt.ps1)" -ForegroundColor Cyan
    Write-Host "-------------------------------------------------------------------"
    Write-Host "常用命令："
    Write-Host "  .\scripts\wt.ps1 new <任务名> [-Prefix feat|fix] [-Port 8001] [-External]"
    Write-Host "      在 .worktrees/<任务名> 创建独立目录与 --no-track 分支，自动分配专属预览端口"
    Write-Host "      （若同名目录/分支已存在，自动追加 4 位随机后缀避免并发撞车；加 -External 改放 ../2026-wt/）"
    Write-Host "      示例：.\scripts\wt.ps1 new todos-ui"
    Write-Host "      示例：.\scripts\wt.ps1 new kb-scroll -Prefix fix"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 list"
    Write-Host "      查看全部隔离工作区、分支、端口、改动状态、交接单及当前合并锁状态"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 sync [任务名]"
    Write-Host "      在功能分支上拉取最新 origin/main 并执行 rebase 保持同步"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 lock [-Branch <分支名>] / .\scripts\wt.ps1 unlock [-Force]"
    Write-Host "      合并入 main 前获取/释放原子互斥锁 (.git/tz-merge.lock)，防止多对话同时写 main"
    Write-Host ""
    Write-Host "  .\scripts\wt.ps1 clean <任务名或分支名> [-Force] [-DeleteRemote]"
    Write-Host "      合入 main 后清理已完成的隔离目录与本地分支（加 -DeleteRemote 同时删远程分支）"
    Write-Host ""
    Write-Host "方案 C（主目录极简混合模式）标准流："
    Write-Host "  1. 单 AI 改小需求：直接在主目录 (main) 改，零额外步骤。"
    Write-Host "  2. 多 AI / 多对话并行：都在主目录里说「并行改 xxx」，AI 自动调本脚本开专属 .worktrees/<slug> 干活。"
    Write-Host "  3. 预览验收满意后：直接回该对话「合并上线」（或在主目录任意对话说「合并 <分支名>」），"
    Write-Host "     AI 自动加锁合入 main、归档文档、刷版本号上线并清理该临时目录。"
    Write-Host ""
}

function Invoke-NewWorktree {
    param([string]$MainRoot, [string]$GitCommonDir)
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
        $baseBranchName = $trimmed
        $baseDirSlug = ($trimmed -replace '[^a-zA-Z0-9._-]', '-')
    } else {
        $baseBranchName = "{0}/{1}" -f $Prefix, $trimmed
        $baseDirSlug = $trimmed
    }

    if ($baseBranchName -eq "main" -or $baseBranchName -eq "master") {
        Write-Host "[错误] 不能为 main 创建新的并行 worktree。" -ForegroundColor Red
        exit 1
    }

    $allocLockPath = Join-Path $GitCommonDir "tz-wt-alloc.lock"
    $allocPayload = ("pid={0};time={1}" -f $PID, (Get-Date -Format "o"))
    $gotAllocLock = Acquire-AtomicFileLock -LockPath $allocLockPath -Content $allocPayload -RetryMs 4000
    if (-not $gotAllocLock) {
        Write-Host "[错误] 另一个对话正在分配工作区（锁文件：$allocLockPath），请 2 秒后重试。" -ForegroundColor Red
        exit 1
    }

    try {
        $baseDir = Get-WorktreeBaseDir -MainRoot $MainRoot -UseExternal:$External
        if (-not (Test-Path $baseDir)) {
            New-Item -ItemType Directory -Path $baseDir -Force | Out-Null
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

        # Auto-dedupe slug & branch if already occupied by another parallel task
        $branchName = $baseBranchName
        $dirSlug = $baseDirSlug
        $targetDir = Join-Path $baseDir $dirSlug

        $attempt = 0
        while ($attempt -lt 6) {
            $dirTaken = (Test-Path $targetDir)
            & git -C $MainRoot show-ref --verify --quiet ("refs/heads/{0}" -f $branchName)
            $localTaken = ($LASTEXITCODE -eq 0)
            & git -C $MainRoot show-ref --verify --quiet ("refs/remotes/origin/{0}" -f $branchName)
            $remoteTaken = ($LASTEXITCODE -eq 0)

            if (-not $dirTaken -and -not $localTaken -and -not $remoteTaken) {
                break
            }
            $suffix = New-ShortRandomSuffix
            $branchName = "{0}-{1}" -f $baseBranchName, $suffix
            $dirSlug = "{0}-{1}" -f $baseDirSlug, $suffix
            $targetDir = Join-Path $baseDir $dirSlug
            $attempt++
        }

        if (Test-Path $targetDir) {
            Write-Host "[错误] 无法分配唯一目录，请换一个任务名。" -ForegroundColor Red
            exit 1
        }

        $worktrees = Get-WorktreeEntries -MainRoot $MainRoot
        $assignedPort = Get-FreePreviewPort -Worktrees $worktrees -RequestedPort $Port

        Write-Host "[2/3] 正在创建独立 Worktree 与分支 $branchName ..." -ForegroundColor Cyan
        # Use --no-track so the feature branch NEVER tracks origin/main (prevents accidental bare git push to main)
        & git -C $MainRoot worktree add --no-track -b $branchName $targetDir $baseRef
        if ($LASTEXITCODE -ne 0) {
            Write-Host "[错误] 创建 worktree 失败，请检查上方 Git 报错信息。" -ForegroundColor Red
            exit 1
        }

        Write-Host "[3/3] 正在写入专属预览端口与元信息 (.wt-port = $assignedPort)..." -ForegroundColor Cyan
        Set-Content -Path (Join-Path $targetDir ".wt-port") -Value $assignedPort -Encoding Ascii
        $metaObj = [PSCustomObject]@{
            branch    = $branchName
            slug      = $dirSlug
            port      = $assignedPort
            baseRef   = $baseRef
            createdAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        }
        $metaJson = $metaObj | ConvertTo-Json -Depth 3
        [System.IO.File]::WriteAllText((Join-Path $targetDir ".wt-meta.json"), $metaJson, (New-Object System.Text.UTF8Encoding($false)))

        $relDir = if ($External) { $targetDir } else { ".worktrees\$dirSlug" }

        Write-Host ""
        Write-Host "================ 专属隔离工作区已就绪 ================" -ForegroundColor Green
        Write-Host ("相对路径   : {0}" -f $relDir)
        Write-Host ("绝对路径   : {0}" -f $targetDir)
        Write-Host ("独立分支   : {0} (基于 {1})" -f $branchName, $baseRef)
        Write-Host ("专属端口   : {0}  ->  http://127.0.0.1:{0}/" -f $assignedPort)
        Write-Host ("预览命令   : python -m http.server {0} -d `"{1}`"" -f $assignedPort, $targetDir)
        Write-Host ("Git 前缀   : git -C `"{0}`" <子命令>" -f $targetDir)
        Write-Host "------------------------------------------------------"
        Write-Host "提示："
        Write-Host "  - 本对话所有代码读写与 Git 操作均限定在该目录内，绝不触碰主目录根目录与其他 .worktrees/*。"
        Write-Host ("  - 验收满意后，直接回「合并上线」（或在主目录对话说：合并 {0}）即可自动加锁上线并清理。" -f $branchName)
        Write-Host "======================================================" -ForegroundColor Green
        Write-Host ""
    } finally {
        if (Test-Path $allocLockPath) {
            Remove-Item -Path $allocLockPath -Force -ErrorAction SilentlyContinue
        }
    }
}

function Invoke-ListWorktrees {
    param([string]$MainRoot, [string]$GitCommonDir)
    $worktrees = Get-WorktreeEntries -MainRoot $MainRoot
    if ($worktrees.Count -eq 0) {
        Write-Host "未找到任何 worktree。" -ForegroundColor Yellow
        return
    }

    Write-Host ""
    $mergeLockPath = Join-Path $GitCommonDir "tz-merge.lock"
    if (Test-Path $mergeLockPath) {
        $lockInfo = (Get-Content -Path $mergeLockPath -Raw -ErrorAction SilentlyContinue)
        Write-Host ("[合并锁状态] 锁定中！详情：{0}" -f ($lockInfo -replace '\s+', ' ').Trim()) -ForegroundColor Yellow
    } else {
        Write-Host "[合并锁状态] 空闲（可安全执行合入 main）" -ForegroundColor Green
    }

    Write-Host ""
    Write-Host "当前活跃 Worktree 列表：" -ForegroundColor Cyan
    Write-Host ("{0,-28} {1,-7} {2,-10} {3,-10} {4}" -f "分支", "端口", "状态", "交接单", "目录")
    Write-Host ("-" * 102)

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

        Write-Host ("{0,-28} {1,-7} {2,-10} {3,-10} {4}" -f $branchLabel, $portLabel, $dirtyLabel, $handoffLabel, $wt.Path)
    }
    Write-Host ""
}

function Invoke-MergeLock {
    param([string]$GitCommonDir)
    $lockPath = Join-Path $GitCommonDir "tz-merge.lock"
    $label = if (-not [string]::IsNullOrWhiteSpace($Branch)) { $Branch.Trim() } elseif (-not [string]::IsNullOrWhiteSpace($Name)) { $Name.Trim() } else { "unknown" }
    $payloadObj = [PSCustomObject]@{
        branch    = $label
        pid       = $PID
        createdAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    }
    $payload = $payloadObj | ConvertTo-Json -Compress
    $acquired = Acquire-AtomicFileLock -LockPath $lockPath -Content $payload -RetryMs 0
    if (-not $acquired) {
        $existing = (Get-Content -Path $lockPath -Raw -ErrorAction SilentlyContinue)
        Write-Host "[锁定冲突] 当前已有另一个对话正在向 main 合并，严禁并发合入！" -ForegroundColor Red
        Write-Host ("           当前持锁信息：{0}" -f ($existing -replace '\s+', ' ').Trim()) -ForegroundColor Yellow
        Write-Host "           请稍等对方完成后重试；若确认是异常中断遗留的死锁，可运行：.\scripts\wt.ps1 unlock -Force" -ForegroundColor Yellow
        exit 2
    }
    Write-Host ("[已加锁] 成功获取 main 合并互斥锁（分支：$label）。合并完成后请务必执行 .\scripts\wt.ps1 unlock。" ) -ForegroundColor Green
}

function Invoke-MergeUnlock {
    param([string]$GitCommonDir)
    $lockPath = Join-Path $GitCommonDir "tz-merge.lock"
    if (-not (Test-Path $lockPath)) {
        Write-Host "[提示] 当前没有活跃的合并锁。" -ForegroundColor Yellow
        return
    }
    Remove-Item -Path $lockPath -Force -ErrorAction Stop
    Write-Host "[已解锁] 已释放 main 合并互斥锁。" -ForegroundColor Green
}

function Find-WorktreeMatch {
    param([array]$Worktrees, [string]$MainRoot, [string]$Query)
    $normMain = Normalize-WinPath -P ((Resolve-Path $MainRoot).Path)
    $qNorm = Normalize-WinPath -P $Query
    foreach ($wt in $Worktrees) {
        $normPath = Normalize-WinPath -P $wt.Path
        if ($normPath -eq $normMain) { continue }
        $leaf = Split-Path -Leaf $wt.Path
        if ($leaf -eq $Query -or $normPath -eq $qNorm -or $wt.Branch -eq $Query -or $wt.Branch -eq ("feat/{0}" -f $Query) -or $wt.Branch -eq ("fix/{0}" -f $Query) -or $wt.Branch -eq ("chore/{0}" -f $Query)) {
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

    $managedInternal = Normalize-WinPath -P (Join-Path $MainRoot ".worktrees")
    $managedExternal = Normalize-WinPath -P (Get-WorktreeBaseDir -MainRoot $MainRoot -UseExternal)
    $isScriptManaged = $targetNorm.StartsWith($managedInternal + "\") -or $targetNorm.StartsWith($managedExternal + "\")
    if (-not $isScriptManaged -and -not $Force) {
        Write-Host "[提示] 该工作区位于外部托管路径（如 Antigravity 内置 Worktree）：$($matched.Path)" -ForegroundColor Yellow
        Write-Host "       为避免干扰 IDE / 客户端状态，默认跳过强制删除；请在对应客户端 UI 清理，或确认后加 -Force 强制移除。" -ForegroundColor Yellow
        return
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
    foreach ($metaFile in @(".wt-port", ".wt-meta.json")) {
        $fp = Join-Path $matched.Path $metaFile
        if (Test-Path $fp) {
            Remove-Item -Path $fp -Force -ErrorAction SilentlyContinue
        }
    }
    if ($Force) {
        & git -C $MainRoot worktree remove --force $matched.Path
    } else {
        & git -C $MainRoot worktree remove $matched.Path
    }
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[错误] 移除 worktree 失败（可能有终端、预览服务或编辑器正占用该目录，关闭后再试）。" -ForegroundColor Red
        exit 1
    }

    & git -C $MainRoot worktree prune

    # Clean empty .worktrees container folder cleanly
    $wtContainer = Join-Path $MainRoot ".worktrees"
    if ((Test-Path $wtContainer) -and ((Get-ChildItem -Path $wtContainer -Force).Count -eq 0)) {
        Remove-Item -Path $wtContainer -Force -ErrorAction SilentlyContinue
    }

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

    Write-Host "[完成] 已清理隔离工作区与分支：$($matched.Branch)" -ForegroundColor Green
}

switch ($Action) {
    "help" {
        Show-Help
    }
    "new" {
        $gitCommon = Get-GitCommonDir
        $mainRoot = Split-Path -Parent $gitCommon
        Invoke-NewWorktree -MainRoot $mainRoot -GitCommonDir $gitCommon
    }
    "list" {
        $gitCommon = Get-GitCommonDir
        $mainRoot = Split-Path -Parent $gitCommon
        Invoke-ListWorktrees -MainRoot $mainRoot -GitCommonDir $gitCommon
    }
    "sync" {
        $mainRoot = Get-MainRepoRoot
        Invoke-SyncWorktree -MainRoot $mainRoot
    }
    "lock" {
        $gitCommon = Get-GitCommonDir
        Invoke-MergeLock -GitCommonDir $gitCommon
    }
    "unlock" {
        $gitCommon = Get-GitCommonDir
        Invoke-MergeUnlock -GitCommonDir $gitCommon
    }
    "clean" {
        $mainRoot = Get-MainRepoRoot
        Invoke-CleanWorktree -MainRoot $mainRoot
    }
}
