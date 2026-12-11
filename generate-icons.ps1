Add-Type -AssemblyName System.Drawing

$dir = Join-Path $PSScriptRoot 'icons'
New-Item -ItemType Directory -Force -Path $dir | Out-Null

function New-SeekerIcon {
    param(
        [int]$Size,
        [string]$Path,
        [bool]$Maskable = $false
    )

    $bitmap = New-Object System.Drawing.Bitmap($Size, $Size)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $graphics.Clear([System.Drawing.Color]::Transparent)

    $rect = New-Object System.Drawing.Rectangle(0, 0, $Size, $Size)
    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        $rect,
        [System.Drawing.Color]::FromArgb(20, 241, 149),
        [System.Drawing.Color]::FromArgb(10, 150, 140),
        45
    )

    if ($Maskable) {
        $graphics.FillRectangle($brush, $rect)
    }
    else {
        $radius = [int]($Size * 0.24)
        $diameter = $radius * 2
        $roundedPath = New-Object System.Drawing.Drawing2D.GraphicsPath
        $roundedPath.AddArc(0, 0, $diameter, $diameter, 180, 90)
        $roundedPath.AddArc($Size - $diameter, 0, $diameter, $diameter, 270, 90)
        $roundedPath.AddArc($Size - $diameter, $Size - $diameter, $diameter, $diameter, 0, 90)
        $roundedPath.AddArc(0, $Size - $diameter, $diameter, $diameter, 90, 90)
        $roundedPath.CloseFigure()
        $graphics.FillPath($brush, $roundedPath)
        $roundedPath.Dispose()
    }

    $factor = if ($Maskable) { 0.64 } else { 0.74 }
    $scale = ($Size * $factor) / 40.0
    $graphics.TranslateTransform((($Size - 40 * $scale) / 2), (($Size - 40 * $scale) / 2))
    $graphics.ScaleTransform($scale, $scale)

    $dark = [System.Drawing.Color]::FromArgb(4, 18, 13)
    $pen = New-Object System.Drawing.Pen($dark, 3.4)
    $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round

    $top = New-Object System.Drawing.Drawing2D.GraphicsPath
    $top.AddBezier(28.6, 10.6, 26.1, 7.4, 20.6, 6.3, 16.7, 8.7)
    $top.AddBezier(16.7, 8.7, 12.8, 11.1, 12.6, 16.0, 16.3, 18.2)
    $top.AddBezier(16.3, 18.2, 20.0, 20.4, 25.4, 19.7, 27.7, 22.8)
    $top.AddBezier(27.7, 22.8, 30.1, 26.0, 27.9, 30.2, 23.5, 31.2)
    $top.AddBezier(23.5, 31.2, 19.9, 32.0, 16.1, 30.9, 13.8, 28.2)
    $graphics.DrawPath($pen, $top)

    $dot = New-Object System.Drawing.SolidBrush($dark)
    $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)

    $dot.Dispose()
    $top.Dispose()
    $pen.Dispose()
    $brush.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}

New-SeekerIcon -Size 192 -Path (Join-Path $dir 'icon-192.png')
New-SeekerIcon -Size 512 -Path (Join-Path $dir 'icon-512.png')
New-SeekerIcon -Size 512 -Path (Join-Path $dir 'icon-maskable-512.png') -Maskable $true
New-SeekerIcon -Size 180 -Path (Join-Path $dir 'apple-touch-icon.png')

Write-Output 'Icons generated.'
