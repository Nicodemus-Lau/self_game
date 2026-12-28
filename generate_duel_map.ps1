Add-Type -AssemblyName System.Drawing

$w = 1600
$h = 806
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality

$rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
$bg = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  $rect,
  [System.Drawing.Color]::FromArgb(58, 20, 30),
  [System.Drawing.Color]::FromArgb(12, 9, 18),
  [System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
$g.FillRectangle($bg, $rect)

# Blood moon glow: layered translucent ellipses.
for ($i = 6; $i -ge 1; $i--) {
  $a = 9 + 7 * (6 - $i)
  $sz = 150 + $i * 80
  $brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb($a, 150, 34, 40))
  $g.FillEllipse($brush, [int](800 - $sz / 2), [int](-190 - $sz / 2), [int]$sz, [int]$sz)
}

# Perspective floor grid around the arena center.
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(95, 170, 42, 48), 1)
for ($i = -8; $i -le 8; $i++) {
  $x = 800 + $i * 105
  $g.DrawLine($pen, 800, 403, $x, 806)
  $g.DrawLine($pen, 800, 403, $x, 0)
}
for ($r = 1; $r -le 7; $r++) {
  $rx = 115 * $r
  $ry = 60 * $r
  $g.DrawEllipse($pen, (800 - $rx), (403 - $ry), (2 * $rx), (2 * $ry))
}

# Raised central platform: dark side faces plus lit top face.
$side = [System.Drawing.Point[]]@(
  [System.Drawing.Point]::new(590,403), [System.Drawing.Point]::new(670,506),
  [System.Drawing.Point]::new(930,506), [System.Drawing.Point]::new(1010,403),
  [System.Drawing.Point]::new(1010,432), [System.Drawing.Point]::new(930,535),
  [System.Drawing.Point]::new(670,535), [System.Drawing.Point]::new(590,432))
$g.FillPolygon((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(22, 10, 14))), $side)

$top = [System.Drawing.Point[]]@(
  [System.Drawing.Point]::new(670,300), [System.Drawing.Point]::new(930,300),
  [System.Drawing.Point]::new(1010,403), [System.Drawing.Point]::new(930,506),
  [System.Drawing.Point]::new(670,506), [System.Drawing.Point]::new(590,403))
$topRect = New-Object System.Drawing.Rectangle 590, 300, 420, 206
$topBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
  $topRect,
  [System.Drawing.Color]::FromArgb(92, 34, 42),
  [System.Drawing.Color]::FromArgb(28, 14, 22),
  [System.Drawing.Drawing2D.LinearGradientMode]::Vertical)
$g.FillPolygon($topBrush, $top)
$g.DrawPolygon((New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(150, 198, 122, 72), 3)), $top)
$g.DrawPolygon((New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(110, 92, 44, 44), 2)), $side)

# Four corner pillars with visible top and side faces.
foreach ($cx in 150, 1450) {
  foreach ($cy in 130, 690) {
    $g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(18, 10, 14))),
      ($cx - 26), ($cy - 60), 52, 120)
    $pTop = [System.Drawing.Point[]]@(
      [System.Drawing.Point]::new($cx - 26, $cy - 60),
      [System.Drawing.Point]::new($cx + 26, $cy - 60),
      [System.Drawing.Point]::new($cx + 40, $cy - 74),
      [System.Drawing.Point]::new($cx - 12, $cy - 74))
    $pSide = [System.Drawing.Point[]]@(
      [System.Drawing.Point]::new($cx + 26, $cy - 60),
      [System.Drawing.Point]::new($cx + 40, $cy - 74),
      [System.Drawing.Point]::new($cx + 40, $cy + 46),
      [System.Drawing.Point]::new($cx + 26, $cy + 60))
    $g.FillPolygon((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(68, 30, 28))), $pTop)
    $g.FillPolygon((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(32, 14, 16))), $pSide)
    $g.FillEllipse((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 222, 96, 52))),
      ($cx - 36), ($cy - 88), 72, 18)
  }
}

# Ritual rings on the platform.
$rp = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(130, 214, 144, 82), 2)
$g.DrawEllipse($rp, 690, 293, 220, 220)
$g.DrawEllipse((New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(90, 184, 112, 58), 1)), 720, 323, 160, 160)

$bmp.Save('assets/maps/duel.jpg', [System.Drawing.Imaging.ImageFormat]::Jpeg)
$thumb = New-Object System.Drawing.Bitmap 320, 161
$tg = [System.Drawing.Graphics]::FromImage($thumb)
$tg.DrawImage($bmp, 0, 0, 320, 161)
$thumb.Save('assets/maps/duel-thumb.jpg', [System.Drawing.Imaging.ImageFormat]::Jpeg)

$g.Dispose()
$bmp.Dispose()
$tg.Dispose()
$thumb.Dispose()
Write-Output 'duel map generated'
