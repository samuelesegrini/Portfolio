// 10/12/2026 (sicurezza): firma l'APK di release con la chiave salvata nei Secrets del repository.
// Lo usa il workflow Rilascio dopo "tauri android init": aggiunge la firma a gen/android/app/build.gradle.kts
// e scrive keystore.properties. La chiave e le password non finiscono mai nel repository.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const android = join(dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'gen', 'android');
const { ANDROID_KEY_ALIAS: alias, ANDROID_KEY_PASSWORD: pwd, ANDROID_KEY_FILE: file } = process.env;
if (!alias || !pwd || !file) throw new Error('Mancano ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD o ANDROID_KEY_FILE');
writeFileSync(join(android, 'keystore.properties'), `keyAlias=${alias}\npassword=${pwd}\nstoreFile=${file}\n`);

const p = join(android, 'app', 'build.gradle.kts');
let g = readFileSync(p, 'utf8');
const firma = `
    signingConfigs {
        create("release") {
            val props = Properties()
            props.load(FileInputStream(rootProject.file("keystore.properties")))
            keyAlias = props["keyAlias"] as String
            keyPassword = props["password"] as String
            storeFile = file(props["storeFile"] as String)
            storePassword = props["password"] as String
        }
    }`;
if (!/^android \{/m.test(g) || !/getByName\("release"\) \{/.test(g)) throw new Error('build.gradle.kts: struttura inattesa, firma non aggiunta');
g = 'import java.io.FileInputStream\n' + (/import java\.util\.Properties/.test(g) ? '' : 'import java.util.Properties\n') + g;
g = g.replace(/^android \{/m, m => m + firma);
g = g.replace(/getByName\("release"\) \{/, m => m + '\n            signingConfig = signingConfigs.getByName("release")');
writeFileSync(p, g);
console.log('Firma di release aggiunta a ' + p);
