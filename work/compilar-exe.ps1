# Compila os dois executáveis com o HTML atual embutido. Rode da raiz do repositório:
#   powershell -ExecutionPolicy Bypass -File work\compilar-exe.ps1
$ErrorActionPreference = "Stop"
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$common = @("/nologo","/optimize+","/r:System.Web.Extensions.dll","/r:System.Windows.Forms.dll","/r:System.Drawing.dll",
  "/resource:outputs\escala-enfermagem.html,EscalaFacil.html")

& $csc @common /target:winexe /out:outputs\EscalaFacil-Windows.exe work\EscalaFacilWindows.cs
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& $csc @common /target:exe /define:VALIDATION /out:work\EscalaFacil-Verificacao.exe work\EscalaFacilWindows.cs
exit $LASTEXITCODE
