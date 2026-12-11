"""Verify the local Studio APK before replacing the public preview artifact."""
import hashlib,json,re,subprocess,zipfile
from pathlib import Path
root=Path(__file__).resolve().parent.parent
apk=root/'android/app/build/outputs/apk/release/app-release.apk'
sdk=Path.home()/'AppData/Local/Android/Sdk/build-tools/36.0.0'
def run(*args):return subprocess.check_output([str(a) for a in args],text=True,encoding='utf-8',errors='replace')
badging=run(sdk/'aapt.exe','dump','badging',apk)
config=json.loads((root/"app.json").read_text(encoding="utf-8"))["expo"]
assert f"versionCode='{config['android']['versionCode']}'" in badging and f"versionName='{config['version']}'" in badging,badging[:250]
manifest=run(sdk/'aapt.exe','dump','xmltree',apk,'AndroidManifest.xml')
assert 'screenOrientation(0x0101001e)=(type 0x10)0x0' in manifest,'Landscape orientation missing'
assert 'usesCleartextTraffic(0x010104ec)=(type 0x12)0x0' in manifest,'Global cleartext was enabled'
assert 'networkSecurityConfig' in manifest and 'android.permission.ACCESS_LOCAL_NETWORK' in manifest
resources=run(sdk/'aapt.exe','dump','--values','resources',apk)
resource=re.search(r'resource (0x[0-9a-f]+) com\.versecue\.remote:xml/versecue_network_security: t=.*?\n\s+\(string8\) "([^"\n]+)"',resources)
assert resource,'Scoped network security resource missing'
assert 'networkSecurityConfig(0x01010527)=@'+resource.group(1) in manifest,'Manifest does not use the scoped policy'
networkPath=resource.group(2)
network=run(sdk/'aapt.exe','dump','xmltree',apk,networkPath)
assert 'versecue.local' in network and 'cleartextTrafficPermitted' in network
with zipfile.ZipFile(apk) as archive:
 bundle=archive.read('assets/index.android.bundle');assert len(bundle)>100000,'JavaScript bundle missing or empty'
 assert archive.getinfo(networkPath).file_size>0
signing=run(sdk/'apksigner.bat','verify','--print-certs',apk)
expected='fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c'
assert expected in signing,'Signing certificate differs from the installed preview'
report={'version':config['version'],'build':config['android']['versionCode'],'platform':'Android arm64','sha256':hashlib.sha256(apk.read_bytes()).hexdigest(),'bytes':apk.stat().st_size,'bundleBytes':len(bundle),'signerSha256':expected,'checks':['landscape','JavaScript bundle included','existing signing identity','global cleartext disabled','scoped local-network security XML included','ACCESS_LOCAL_NETWORK permission'],'limits':['Physical phone not tested','iPhone installer not built']}
(root/'artifacts/studio-apk-verification.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report,indent=2))
