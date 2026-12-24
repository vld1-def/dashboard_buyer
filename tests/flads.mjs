/* ═══════════ АКАУНТИ З ФАЙЛА — В ADSPOWER ═══════════

   «файли які я загружаю в срм, розбирати на частини (визначати що є що
   можна в ручному режимі) і загружати в адспавер … декілька … всі або
   вибирати … папку куди відправляти і у файлі позначати які вже
   відправлені».

   Усі дані тут вигадані: справжніх логінів і куків у тестах нема. */
import fs from 'node:fs';

let pass = 0, fail = 0;
const ok = (w, c, x) => { if (c) { pass++; console.log('ok   ' + w); }
  else { fail++; console.log('FAIL ' + w + (x !== undefined ? '\n       ' + JSON.stringify(x).slice(0, 400) : '')); } };

const FL = fs.readFileSync('build/files.js', 'utf8');
const CSS = fs.readFileSync('build/design.css', 'utf8');
const PY = fs.readFileSync('tools/adspower-bridge.py', 'utf8');
const OUT = fs.readFileSync('index.html', 'utf8');

/* Чисті функції розбору — виконуємо їх по-справжньому. */
const a = FL.indexOf('const FL_AP_URL');
const b = FL.indexOf('let flAp = null;');
const api = new Function(FL.slice(a, b)
  + '\nreturn { flApStrip, flApDelim, flApParse, flApProxy, flApKind, flApBody, flApMarkText, flApRemarkIssue, FL_AP_URL };')();

const COOKIE = '[{"domain":".facebook.com","name":"c_user","value":"100000000000001"},{"domain":".facebook.com","name":"xs","value":"a:b;c"}]';
const TXT = [
  'buyer accounts, batch 7',
  'anna@example.com|Passw0rd!|JBSW Y3DP EHPK 3PXP|' + COOKIE + '|Mozilla/5.0 (Windows NT 10.0) Chrome/120|proxy.example.net:8080:pu:pp',
  'bob@example.com|hunter2|JBSWY3DPEHPK3PXP|' + COOKIE + '|Mozilla/5.0 (X11) Chrome/119|10.0.0.5.example:3128 @123456789 #warm',
  '',
  'carl@example.com|qwerty|JBSWY3DPEHPK3PXP|' + COOKIE + '|Mozilla/5.0 (Mac) Chrome/118| [ads:77]'
].join('\r\n');

const p = api.flApParse(TXT);
ok('заголовок і порожній рядок — не акаунти', p.rows.length === 3 && p.rows[0].line === 1, p.rows.map(r => r.line));
ok('роздільник знайдено, куки не порізані', p.delim === '|' && p.rows[0].cells[3] === COOKIE, p.rows[0].cells.length);
ok('ролі стовпчиків вгадано', JSON.stringify(p.map) === JSON.stringify(['login', 'pass', 'fakey', 'cookie', 'ua', 'proxy']), p.map);
ok('відправлений рядок упізнано і не вибрано', p.rows[2].sent === '77' && p.rows[2].sel === false && p.rows[0].sel === true);
ok('дописані @кабінет і #тег не стали полями', p.rows[1].tail === '@123456789 #warm' && p.rows[1].cells.length === 6, p.rows[1]);

const body = api.flApBody(p.rows[0], p.map, '555', 'batch.txt');
ok('тіло профілю: папка, логін, пароль, 2FA без пробілів', body.group_id === '555' && body.username === 'anna@example.com'
  && body.password === 'Passw0rd!' && body.fakey === 'JBSWY3DPEHPK3PXP' && body.name === 'anna@example.com', body);
ok('куки йдуть цілими, з дозволом на помилку перевірки', body.cookie === COOKIE && body.ignore_cookie_error === '1');
ok('проксі host:port:user:pass розібрано', body.user_proxy_config.proxy_host === 'proxy.example.net'
  && body.user_proxy_config.proxy_port === '8080' && body.user_proxy_config.proxy_user === 'pu'
  && body.user_proxy_config.proxy_password === 'pp' && body.user_proxy_config.proxy_soft === 'other', body.user_proxy_config);
ok('юзер-агент і примітка з назвою файла', body.fingerprint_config.ua.startsWith('Mozilla/5.0') && /CRM: batch\.txt line 2/.test(body.remark));
ok('cookies and UA are excluded from Remark, other fields retained', !body.remark.includes(COOKIE)
  && !body.remark.includes('Mozilla/') && body.remark.includes('Passw0rd!')
  && body.remark.includes('proxy.example.net') && body.remark.includes('JBSW Y3DP EHPK 3PXP'));
const LONG_COOKIE = '[{"name":"xs","value":"' + 'Z'.repeat(4500) + '"}]';
const withLong = api.flApParse('test@example.com|pw|' + LONG_COOKIE + '|Mozilla/5.0 (Windows NT 10.0)|extra #tag');
const longBody = api.flApBody(withLong.rows[0], ['login','pass','cookie','ua','skip'], '0', 'file.txt');
ok('long cookies still reach profile, not Remark; tag and extra data remain', longBody.cookie === LONG_COOKIE
  && longBody.remark.length < 2000 && !longBody.remark.includes('Z'.repeat(50))
  && !longBody.remark.includes('Mozilla/') && longBody.remark.includes('extra') && longBody.remark.includes('#tag'));
const unmapped = api.flApBody(withLong.rows[0], ['login','pass','skip','skip','skip'], '0', 'file.txt');
ok('detected cookie and UA excluded even if unmapped', !unmapped.remark.includes('Z'.repeat(50)) && !unmapped.remark.includes('Mozilla/'));
ok('2000 character boundary and over-limit guard', api.flApRemarkIssue({remark:'a'.repeat(2000)}) === ''
  && /2001 characters/.test(api.flApRemarkIssue({remark:'a'.repeat(2001)})));
ok('preflight occurs before profile creation', /flApRemarkIssue\(body\)[\s\S]*?flApCall\('\/api\/v1\/user\/create', body\)/.test(FL));
const fpX = api.flApBody(p.rows[1], p.map, '0', 'f').fingerprint_config;
const fpNone = api.flApBody({ line: 0, cells: ['x@example.com', 'pw'], tail: '' }, ['login', 'pass'], '0', 'f').fingerprint_config;
const fpIos = api.flApBody({ line: 0, cells: ['x@example.com', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'], tail: '' }, ['login', 'ua'], '0', 'f').fingerprint_config;
ok('завжди Windows: чужий або відсутній UA замінюється випадковим Windows', [fpX, fpNone, fpIos].every(f => !f.ua
  && JSON.stringify(f.random_ua.ua_system_version) === '["Windows 10","Windows 11"]'), [fpX, fpNone, fpIos]);
ok('UA від Windows із файла лишається як є', /Windows NT 10\.0/.test(body.fingerprint_config.ua) && !body.fingerprint_config.random_ua);
ok('без проксі — no_proxy', api.flApBody({ line: 0, cells: ['x@example.com', 'pw'], tail: '' }, ['login', 'pass'], '0', 'f')
  .user_proxy_config.proxy_soft === 'no_proxy');
ok('рядок без логіна й куків не відправляється', api.flApBody({ line: 0, cells: ['a', 'b'], tail: '' }, ['skip', 'note'], '0', 'f') === null);

ok('проксі user:pass@host:port і socks5', api.flApProxy('socks5://u:p@px.example.org:1080').proxy_type === 'socks5'
  && api.flApProxy('u:p@px.example.org:1080').proxy_user === 'u');
ok('логін:пароль — не проксі', api.flApProxy('john:12345') === null && api.flApKind('john:12345') === '');

/* Формат «логін:пароль» без інших роздільників. */
const p2 = api.flApParse('dave@example.com:pw1\neve@example.com:pw2\n');
ok('двокрапка як роздільник, пароль — за логіном', p2.delim === ':' && p2.rows.length === 2
  && p2.map[0] === 'login' && p2.map[1] === 'pass', p2);

/* Позначки у файлі. */
const marked = api.flApMarkText(TXT, { 1: '101', 2: '102', 4: '999' });
const ml = marked.split('\r\n');
ok('позначка дописана в кінець потрібних рядків', ml[1].endsWith(' [ads:101]') && ml[2].endsWith('#warm [ads:102]'), ml[2].slice(-30));
ok('повторна відправка: стара позначка замінюється новим номером, без дубля', ml[4].endsWith(' [ads:999]') && !/ads:77/.test(ml[4]) && (ml[4].match(/\[ads:/g) || []).length === 1, ml[4]);
ok('кінці рядків і решта файла не змінились', marked.includes('\r\n') && ml.length === 5 && ml[0] === 'buyer accounts, batch 7' && ml[3] === '');
ok('після позначки рядок читається як відправлений', api.flApParse(marked).rows.every(r => r.sent));

/* Сторінка. */
ok('кнопка AdsPower у перегляді файла', /onclick="flApOpen\(\)"/.test(FL));
ok('позначки пишуться кожні десять профілів і в кінці', /if \(made % 10 === 0\) await flush\(\);/.test(FL) && /\n  await flush\(\);/.test(FL));
ok('запис файла — спільний для Save і відправки', /async function flTxtPut\(text\)/.test(FL) && /try \{ await flTxtPut\(text\); \}/.test(FL));
ok('пароль у таблиці не показується', /if \(type === 'pass'\) return '(\\u2022|•)/.test(FL));
ok('вибір: усі невідправлені або по одному', /window\.flApAll = function/.test(FL) && /window\.flApSel = function/.test(FL));
ok('папка: список, нова, запамʼятовується', /\/api\/v1\/group\/list\?page=/.test(FL) && /\/api\/v1\/group\/create/.test(FL)
  && /localStorage\.setItem\('fl-ap-group'/.test(FL));
ok('сторінка ходить лише на місток цього компʼютера', api.FL_AP_URL === 'http://127.0.0.1:50326');
ok('стилі панелі є', /\.fl-ap-tbl th \{/.test(CSS) && /\.fl-ads \{/.test(CSS));

/* Місток. */
ok('місток слухає лише 127.0.0.1', /ThreadingHTTPServer\(\('127\.0\.0\.1', PORT\), Bridge\)/.test(PY));
ok('місток пускає лише сайт CRM і localhost', /ORIGINS = \{'https:\/\/vld1-def\.github\.io'\}/.test(PY));
const routes = (PY.match(/ROUTES = \{([\s\S]*?)\n\}/) || ['', ''])[1];
ok('місток пропускає рівно три виклики AdsPower', (routes.match(/\('/g) || []).length === 3
  && /group\/list/.test(routes) && /group\/create/.test(routes) && /user\/create/.test(routes)
  && !/delete|start|stop|cookies/.test(routes), routes);
ok('місток не пише в журнал того, що через нього йде', /def log_request\(self/.test(PY) && /protocol_version = 'HTTP\/1\.0'/.test(PY));
/* Запуск містка кнопкою з сайту. */
const INST = fs.readFileSync('tools/adspower-bridge-install.bat', 'utf8');
const BAT = fs.readFileSync('tools/adspower-bridge.bat', 'utf8');
ok('кнопка Start bridge відкриває adsbridge:// і перепитує місток', /window\.flApStart = function/.test(FL)
  && /fr\.src = 'adsbridge:\/\/start';/.test(FL) && /onclick="flApStart\(\)"/.test(FL));
ok('установник пише лише в реєстр поточного користувача', (INST.match(/reg add "HKCU\\Software\\Classes\\adsbridge/g) || []).length === 3
  && !/HKLM|HKEY_LOCAL_MACHINE/i.test(INST));
/* Головне: те, що сторінка напише після adsbridge://, до програми не
   доходить. %1 у команді означав би, що будь-який сайт може дописати
   свої аргументи до cmd. */
const cmdLine = (INST.match(/shell\\open\\command" \/ve \/d "(.*)" \/f/) || ['', ''])[1];
ok('посилання програмі не передається (без %1)', cmdLine.includes('adspower-bridge.bat\\" protocol') && !/%1|%\*|%L/i.test(cmdLine), cmdLine);
ok('установник уміє прибрати за собою', /reg delete "HKCU\\Software\\Classes\\adsbridge" \/f/.test(INST));
ok('запущений із сайту місток не лишає вікна з pause', /if \/i "%~1"=="protocol" set "FROM_CRM=1"/.test(BAT)
  && /if not defined FROM_CRM pause/.test(BAT));
ok('bat-файли з кінцями рядків Windows', /\r\n/.test(INST) && /\r\n/.test(BAT) && !/[^\r]\n/.test(INST) && !/[^\r]\n/.test(BAT));

ok('і це доїхало в зібраний index.html', /flApSend = async function/.test(OUT) && /\.fl-ap-tbl/.test(OUT));

console.log('\n' + pass + ' ok, ' + fail + ' fail');
if (fail) process.exit(1);
