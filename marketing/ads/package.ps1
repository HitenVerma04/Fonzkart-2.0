# Run after render.sh: makes out/jpg/*.jpg (quality 92) from the PNGs and zips everything into out/Fonzkart-Ad-Banners.zip.
#   powershell -ExecutionPolicy Bypass -File marketing/ads/package.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$out = Join-Path $PSScriptRoot 'out'
$jpgDir = Join-Path $out 'jpg'
New-Item -ItemType Directory -Force $jpgDir | Out-Null
Get-ChildItem $jpgDir -Filter *.jpg | Remove-Item -Confirm:$false

$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality, [long]92)

foreach ($png in Get-ChildItem $out -Filter 'ad*.png') {
  $img = [System.Drawing.Image]::FromFile($png.FullName)
  try {
    # Flatten onto white (JPG has no transparency) at the same pixel size.
    $bmp = New-Object System.Drawing.Bitmap $img.Width, $img.Height
    $bmp.SetResolution($img.HorizontalResolution, $img.VerticalResolution)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::White)
    $g.DrawImage($img, 0, 0, $img.Width, $img.Height)
    $g.Dispose()
    $bmp.Save((Join-Path $jpgDir ($png.BaseName + '.jpg')), $codec, $params)
    $bmp.Dispose()
  } finally { $img.Dispose() }
  Write-Output "jpg/$($png.BaseName).jpg"
}

$zip = Join-Path $out 'Fonzkart-Ad-Banners.zip'
if (Test-Path $zip) { Remove-Item $zip -Confirm:$false }
# Windows' tar writes the zip with forward-slash paths, so jpg/ opens as a folder on a Mac too (Compress-Archive in
# PowerShell 5.1 writes backslashes).
$names = @(Get-ChildItem $out -Filter 'ad*.png' | ForEach-Object Name) + @(Get-ChildItem $out -Filter '*.pdf' | ForEach-Object Name) +
  @(Get-ChildItem $jpgDir -Filter *.jpg | ForEach-Object { "jpg/$($_.Name)" })
Push-Location $out
try { & "$env:SystemRoot\System32\tar.exe" -a -cf 'Fonzkart-Ad-Banners.zip' @names } finally { Pop-Location }
if ($LASTEXITCODE -ne 0) { throw "tar failed ($LASTEXITCODE)" }
Write-Output "Fonzkart-Ad-Banners.zip $([math]::Round((Get-Item $zip).Length / 1MB, 1)) MB"
