param(
    [switch]$Push
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$repoName = gh repo view (git -C $repoRoot remote get-url origin) --json nameWithOwner --jq .nameWithOwner
if ($LASTEXITCODE -ne 0 -or -not $repoName) {
    throw 'Could not resolve the GitHub repository.'
}

$wikiUrl = "https://github.com/$repoName.wiki.git"
$wikiClone = Join-Path ([IO.Path]::GetTempPath()) ("wiki-" + [guid]::NewGuid().ToString('N'))
git clone $wikiUrl $wikiClone
if ($LASTEXITCODE -ne 0) {
    throw "Create the initial Home page at https://github.com/$repoName/wiki before cloning the wiki."
}

$mapping = [ordered]@{
    'docs/wiki/Home.md' = 'Home.md'
    'docs/wiki/_Sidebar.md' = '_Sidebar.md'
    'docs/ROADMAP.md' = 'Roadmap.md'
    'docs/ARCHITECTURE.md' = 'Architecture.md'
    'docs/DESIGN.md' = 'Design.md'
    'docs/SECURITY-ENGINEERING.md' = 'Security.md'
    'docs/QUALITY.md' = 'Quality.md'
    'docs/SUBMISSION.md' = 'Submission.md'
    'docs/SEO.md' = 'SEO.md'
    'docs/RUNTIME.md' = 'Runtime.md'
    'docs/PACKAGE.md' = 'Package.md'
    'mobile/README.md' = 'Mobile.md'
}
New-Item -ItemType Directory -Force -Path (Join-Path $wikiClone 'images') | Out-Null
Copy-Item -Path (Join-Path $repoRoot 'docs/screenshots/*.jpg') -Destination (Join-Path $wikiClone 'images')
Copy-Item -LiteralPath (Join-Path $repoRoot 'docs/phone.jpg'), (Join-Path $repoRoot 'public/mark.svg') -Destination (Join-Path $wikiClone 'images')
foreach ($source in $mapping.Keys) {
    $body = [IO.File]::ReadAllText((Join-Path $repoRoot $source))
    $body = $body.Replace('screenshots/', 'images/').Replace('](phone.jpg)', '](images/phone.jpg)')
    $body = $body.Replace('../../public/mark.svg', 'images/mark.svg').Replace('../images/', 'images/')
    $body = $body.Replace('](../SECURITY.md)', "](https://github.com/$repoName/blob/main/SECURITY.md)")
    foreach ($file in @('PROJECT-REPORT.md','Leafquay-report.html','Leafquay.pptx')) {
        $body = $body.Replace("]($file)", "](https://github.com/$repoName/blob/main/docs/$file)")
    }
    foreach ($file in $mapping.Keys) {
        if ($file.StartsWith('docs/')) {
            $name = [IO.Path]::GetFileName($file)
            $target = [IO.Path]::GetFileNameWithoutExtension($mapping[$file])
            $body = $body.Replace("]($name)", "](https://github.com/$repoName/wiki/$target)")
        }
    }
    [IO.File]::WriteAllText((Join-Path $wikiClone $mapping[$source]), $body, [Text.UTF8Encoding]::new($false))
}
git -C $wikiClone status --short
if (-not $Push) {
    Write-Output "Preview prepared at $wikiClone. Run with -Push to publish."
    return
}

git -C $wikiClone add -- Home.md _Sidebar.md Roadmap.md Architecture.md Design.md Security.md Quality.md Submission.md Runtime.md Package.md SEO.md Mobile.md images
if ($LASTEXITCODE -ne 0) { throw 'Wiki staging failed.' }

git -C $wikiClone diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Output "Wiki is already current: https://github.com/$repoName/wiki"
    return
}
if ($LASTEXITCODE -ne 1) { throw 'Could not inspect wiki changes.' }

git -C $wikiClone commit -m 'docs: publish project engineering guide'
if ($LASTEXITCODE -ne 0) { throw 'Wiki commit failed.' }
git -C $wikiClone push
if ($LASTEXITCODE -ne 0) { throw 'Wiki push failed.' }

Write-Output "Published https://github.com/$repoName/wiki"
