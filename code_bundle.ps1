$root = (Get-Location).Path
$buf = [System.Text.StringBuilder]::new()
Get-ChildItem -Recurse -File | Where-Object {
    $_.FullName -notmatch '\\(\.git|\.vscode|node_modules|\.qa_backup|spots)\\' -and
    $_.Extension -notin @('.wasm', '.png', '.jpg', '.ico', '.ps1') -and
    $_.Name -notlike '*bundle*.txt'
} | Sort-Object FullName | ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1).Replace('\', '/')
    [void]$buf.Append("<FILE path=`"$rel`">`n" + (Get-Content $_.FullName -Raw -Encoding UTF8) + "`n</FILE>`n`n")
}
$buf.ToString() | Out-File -FilePath "code_bundle.txt" -Encoding UTF8
Write-Host ("Generated code_bundle.txt: {0} chars" -f $buf.Length)
