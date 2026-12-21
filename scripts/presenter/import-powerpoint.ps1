# Convert a trusted local .pptx to editable layers. Requires desktop PowerPoint.
# A fresh output folder keeps private media separate from source control.
param(
  [Parameter(Mandatory)][string]$Path,
  [Parameter(Mandatory)][string]$OutputDirectory
)
$ErrorActionPreference = 'Stop'
$file = (Resolve-Path -LiteralPath $Path).Path
if ([IO.Path]::GetExtension($file) -ne '.pptx') { throw 'Choose a .pptx file.' }
$root = (New-Item -ItemType Directory -Path $OutputDirectory).FullName
$media = (New-Item -ItemType Directory -Path (Join-Path $root 'media')).FullName
Add-Type -AssemblyName System.IO.Compression.FileSystem
function Get-ColorHex($rgb) {
  '#{0:x2}{1:x2}{2:x2}' -f ($rgb -band 255), (($rgb -shr 8) -band 255), (($rgb -shr 16) -band 255)
}
function Read-Part($name) {
  $reader = [IO.StreamReader]::new($zip.GetEntry($name).Open())
  try { [xml]$reader.ReadToEnd() } finally { $reader.Dispose() }
}
function Get-Background($part) {
  $doc = Read-Part $part
  $blip = $doc.SelectSingleNode("//*[local-name()='bg']//*[local-name()='blip']")
  if (!$blip) { return }
  $rels = Read-Part ($part -replace '/([^/]+)$','/_rels/$1.rels')
  $rel = $rels.Relationships.Relationship | Where-Object { $_.Id -eq $blip.embed }
  if ($rel.Target -notmatch '^\.\./media/([a-zA-Z0-9_-]+\.(jpeg|jpg|png))$') { return }
  $name = $Matches[1]
  $dest = Join-Path $media $name
  if (!(Test-Path -LiteralPath $dest)) {
    [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry("ppt/media/$name"),$dest)
  }
  @{kind='image';file=$name;x=0;y=0;w=$width;h=$height}
}
function Get-TextLayers($s) {
  $tr = $s.TextFrame2.TextRange
  $starts = @{}
  for ($i=1;$i -le $tr.Paragraphs().Count;$i++) { $starts[$tr.Paragraphs($i,1).Start] = $true }
  $count = $tr.Lines().Count
  for ($i=1;$i -le $count;$i++) {
    $line = $tr.Lines($i,1)
    if (!$line.Text.Trim()) { continue }
    $format = $line.ParagraphFormat
    $bullet = $format.Bullet
    $marker = $starts.ContainsKey($line.Start) -and $bullet.Type -gt 0
    $runs = $line.Runs().Count
    for ($j=1;$j -le $runs;$j++) {
      $run = $line.Runs($j,1)
      $value = $run.Text.Trim()
      if (!$value) { continue }
      $start = $run.Text.Length - $run.Text.TrimStart().Length
      $r = $tr.Characters($run.Start - $tr.Start + $start + 1,$value.Length)
      $font = $r.Characters(1,1).Font
      $size = $font.Size
      $link = $null
      if ($value -match '^https?://[^\s]+$') { $link = $value }
      $item = @{kind='text';text=$value;x=$r.BoundLeft;w=$r.BoundWidth;size=$size;
        y=($line.BoundTop + $line.BoundHeight - 1.15*$size);
        font=$font.Name;bold=($font.Bold -eq -1);italic=($font.Italic -eq -1);
        color=(Get-ColorHex $font.Fill.ForeColor.RGB)}
      if ($link) { $item.link=$link; $item.color='#0000ff' }
      if ($marker) {
        $dot = $item.Clone()
        $dot.Remove('link')
        $dot.text = if ($bullet.Type -eq 2) { "$($bullet.Number)." } else { [string][char]0x2022 }
        $dot.x = [math]::Max(0,$item.x + [math]::Min(-0.45*$size,$format.FirstLineIndent))
        $dot.w = 0
        $dot.font = 'Arial'
        $dot.bold = $false
        $dot
        $marker = $false
      }
      $item
    }
  }
}
function Get-Layers($shapes, $prefix, $layout) {
  foreach ($s in $shapes) {
    if ($s.Visible -eq 0 -or ($layout -and $s.Type -eq 14) -or $s.Type -in 7,10,11,12,16) { continue }
    $hasText = $s.HasTextFrame -eq -1 -and $s.TextFrame.HasText -eq -1
    $box = @{x=$s.Left;y=$s.Top;w=$s.Width;h=$s.Height}
    if (($s.Type -eq 1 -and $s.AutoShapeType -eq 1) -or $s.Type -eq 9) {
      if ($s.Fill.Visible -or $s.Line.Visible) {
        $box.kind = 'rect'
        $box.color = Get-ColorHex $s.Fill.ForeColor.RGB
        if ($s.Type -eq 9) { $box.color=Get-ColorHex $s.Line.ForeColor.RGB; $box.h=[math]::Max(1,$box.h) }
        if ($s.Line.Visible) { $box.stroke=Get-ColorHex $s.Line.ForeColor.RGB; $box.weight=$s.Line.Weight }
        $box
      }
    } elseif ($s.Type -in 5,6,13 -or ($s.Type -eq 14 -and $s.PlaceholderFormat.ContainedType -eq 13) -or ($s.Type -eq 1 -and !$hasText)) {
      $box.kind='image'
      $box.file="$prefix-$($s.Id).png"
      $s.Export((Join-Path $media $box.file),2,[int]($width*2),[int]($height*2),1)
      $box
    }
    if ($hasText) { Get-TextLayers $s }
  }
}
$zip = [IO.Compression.ZipFile]::OpenRead($file)
$app = New-Object -ComObject PowerPoint.Application
try {
  $ppt = $app.Presentations.Open($file,-1,0,0)
  $width = $ppt.PageSetup.SlideWidth
  $height = $ppt.PageSetup.SlideHeight
  $layouts = @{}
  $pages = foreach ($slide in $ppt.Slides) {
    $n = $slide.SlideIndex
    $layout = $slide.CustomLayout
    $id = $layout.Index
    Write-Host "Importing $n of $($ppt.Slides.Count)"
    if (!$layouts.ContainsKey($id)) {
      $layouts[$id] = @(Get-Background "ppt/slideLayouts/slideLayout$id.xml"; Get-Layers $layout.Shapes "layout$id" $true)
    }
    $objects = @(Get-Background "ppt/slides/slide$n.xml"; Get-Layers $slide.Shapes "page$n" $false)
    @{layout=$layouts[$id];objects=$objects}
  }
  $deck = @{width=$width;height=$height;pages=@($pages)}
  [IO.File]::WriteAllText((Join-Path $root 'layers.json'),($deck | ConvertTo-Json -Depth 10),[Text.UTF8Encoding]::new($false))
} finally {
  if ($ppt) { $ppt.Close() }
  $zip.Dispose()
}
