# Full reproducible ML pipeline on Windows.
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
python dataset/generate_dataset.py --rows 12000 --seed 42
python training/train.py
python training/evaluate.py
python training/explain.py
Write-Host "Artifacts written to models\"
