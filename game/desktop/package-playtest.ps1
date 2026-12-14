# Run from game/ with a fresh build directory printed by npm run build:windows.
param([Parameter(Mandatory)][ValidatePattern('^Ascent-win64-[A-Za-z0-9_-]+$')][string]$Build)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$base=(Resolve-Path -LiteralPath $Build).Path
$media=(Resolve-Path -LiteralPath 'output/playwright').Path
$root=Join-Path $media ('release-'+$Build.Substring(13))
New-Item -ItemType Directory -Path $root -Force | Out-Null
function Write-CheckedArchive([string]$Name,[hashtable]$Files) {
    $output=Join-Path $root $Name
    if (Test-Path -LiteralPath $output) {throw "Already packaged. Use a fresh build folder for $Name"}
    $zip=[IO.Compression.ZipFile]::Open($output,'Create')
    try {
        foreach ($key in ($Files.Keys | Sort-Object)) {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$Files[$key],$key,'Fastest') | Out-Null
        }
    } finally {$zip.Dispose()}
    $check=[IO.Compression.ZipFile]::OpenRead($output)
    try {
        if($check.Entries.Count -ne $Files.Count){throw "Archive count mismatch in $Name"}
        foreach ($entry in $check.Entries) {
            $source=(Get-FileHash -LiteralPath $Files[$entry.FullName] -Algorithm SHA256).Hash
            $stream=$entry.Open()
            try {$copy=(Get-FileHash -InputStream $stream -Algorithm SHA256).Hash}
            finally {$stream.Dispose()}
            if($copy -ne $source){throw "Hash mismatch for $($entry.FullName)"}
        }
    } finally {$check.Dispose()}
    "$Name verified $($Files.Count) entries"
}
if(!(Test-Path -LiteralPath (Join-Path $base 'Ascent.exe'))){throw 'Missing packaged application'}
$player=@{'Ascent/START-HERE.txt'=(Resolve-Path 'desktop/START-HERE.txt').Path}
foreach($item in Get-ChildItem -LiteralPath $base -File -Recurse -Force){
    $relative=$item.FullName.Substring($base.Length+1).Replace('\','/')
    $player["Ascent/$relative"]=$item.FullName
}
$store=@{'Store-draft.md'=(Resolve-Path 'STEAM-PLAYTEST.md').Path
         'Ascent-Gameplay.mp4'=(Join-Path $media 'Ascent-Gameplay.mp4')}
foreach($file in 'community.jpg','header.png','hero.png','library-header.png','library.png','logo.png','main.png','shortcut.png','small.png','vertical.png'){
    $store["Artwork/$file"]=Join-Path $media "steam-art/$file"
}
foreach($shot in 'battle','descent','dungeon','guardian','river','skill','village'){
    $store["Screenshots/$shot.png"]=Join-Path $media "store/$shot.png"
}
Write-CheckedArchive 'Ascent-Windows.zip' $player
Write-CheckedArchive 'Ascent-Steam-Media.zip' $store
Get-ChildItem -LiteralPath $root -Filter '*.zip' | ForEach-Object {
    $hash=(Get-FileHash -LiteralPath $_.FullName).Hash
    "$hash  $($_.Name)"
} | Set-Content -Encoding ascii -LiteralPath (Join-Path $root 'SHA256SUMS.txt')
$root
