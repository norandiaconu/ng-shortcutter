#!/usr/bin/env node
import fs from 'fs';
import spawn from 'cross-spawn';
import readline from 'readline';
import yoctoSpinner from 'yocto-spinner';
import CG from 'console-grid';
import { Octokit } from '@octokit/core';
import { join } from 'node:path';

const spinner = yoctoSpinner();
const log = console.log;
const red = (text: string | number) => color('31m', text);
const green = (text: string | number) => color('32m', text);
const yellow = (text: string | number) => color('33m', text);
const magenta = (text: string | number) => color('35m', text);
const grey = (text: string | number) => color('38;5;238m', text);
const p2 = process.argv[2];
const p3 = process.argv[3];
const args: any = { stdio: 'inherit', reject: true };
let found = false;
const options = {
    defaultMaxWidth: 60,
    nullPlaceholder: '',
    borderH: grey('─'),
    borderV: grey('│'),
    borderTL: grey('┌'),
    borderTC: grey('┬'),
    borderTR: grey('┐'),
    borderCL: grey('├'),
    borderCC: grey('┼'),
    borderCR: grey('┤'),
    borderBL: grey('└'),
    borderBC: grey('┴'),
    borderBR: grey('┘')
};

function $(cmd: string) {
    const child = spawn(cmd, p3 ? [p3] : [], args);
    child.on('error', function (err: any) {
        if (err.code !== 'ENOENT') {
            log(err);
        }
    });
}

switch (p2) {
    case 'a':
        audit();
        break;
    case 'af':
        process.stdout.write(yellow('npm audit fix...'));
        spawn.sync(`npm audit fix`);
        log(yellow(' DONE'));
        audit();
        break;
    case 'b':
        if (scripts().includes('build')) {
            log(yellow('npm run build'));
            $(`npm run build`);
        } else {
            log(yellow('ng build'));
            $(`ng build`);
        }
        break;
    case 'c':
        spinner.start(yellow('cost of dependencies'));
        spawn(`npm list --json`).stdout?.on('data', function (data) {
            const packNames = Object.keys(JSON.parse(data).dependencies);
            const packSizes: Promise<number>[] = [];
            const dir = process.cwd();
            packNames.forEach((name) => {
                packSizes.push(getDirectorySize(`${dir}\\node_modules\\${name}`));
            });
            const formattedPacks: { name: string; size: number }[] = [];
            Promise.all(packSizes).then((sizes) => {
                let totalSize = 0;
                sizes.forEach((size, i) => {
                    const formattedSize = Number((size / 1000000).toFixed(2));
                    formattedPacks.push({ name: packNames[i], size: formattedSize });
                    totalSize += formattedSize;
                });
                formattedPacks.sort((a, b) => b.size - a.size);
                let rows = [];
                formattedPacks.forEach((pack) => {
                    rows.push([green(pack.name), yellow(pack.size.toFixed(2))]);
                });
                rows.push([yellow('Count: ') + red(rows.length), yellow('Total: ') + red(totalSize.toFixed(2) + ' MB')]);
                CG({
                    columns: [green('Name'), yellow('Size (MB)')],
                    rows: rows,
                    options: options
                });
                spinner.stop();
            });
        });
        break;
    case 'd':
        spinner.start(yellow('Unused dependencies'));
        spawn(`npm list --json`).stdout?.on('data', function (data) {
            const packNames = Object.keys(JSON.parse(data).dependencies).filter(
                (name) => !name.includes('@types/') && !name.includes('@typescript-eslint/eslint-plugin')
            );
            const dir = process.cwd();
            let displayNone = true;
            packNames.forEach((name) => {
                found = false;
                searchInFiles(dir, name);
                if (!found) {
                    log(red(name));
                    displayNone = false;
                }
            });
            if (displayNone) {
                log(green('none'));
            }
            spinner.stop();
        });
        break;
    case 'de':
        log(yellow('npm dedupe'));
        $(`npm dedupe`);
        break;
    case 'o':
        spinner.start(yellow('npm outdated'));
        const outdated = spawn(`npm outdated --json`);
        outdated.on('error', function () {});
        outdated.stdout?.on('data', function (data) {
            const rows: string[][] = [];
            const out = JSON.parse(data);
            Object.keys(out).forEach((key) => {
                if (out[key].current === out[key].wanted) {
                    rows.push([yellow(key), yellow(out[key].current), yellow(out[key].wanted), yellow(out[key].latest)]);
                } else {
                    rows.push([red(key), red(out[key].current), red(out[key].wanted), red(out[key].latest)]);
                }
            });
            CG({
                columns: [magenta('Name'), magenta('Current'), magenta('Wanted'), magenta('Latest')],
                rows: rows,
                options: options
            });
            spinner.stop();
        });
        break;
    case 'gc':
        if (p3) {
            log(yellow('ng generate component ') + magenta(p3));
            $(`ng g c`);
        } else {
            log(red('Provide component name'));
        }
        break;
    case 'g':
        log(yellow('npm list ') + green('-g'));
        $(`npm ls -g`);
        break;
    case 'gi':
        if (p3) {
            log(yellow('npm install ') + magenta(p3) + green(' -g'));
            $(`npm i -g`);
        } else {
            log(red('Updating...'));
            $(`npm i ng-shortcutter -g`);
        }
        break;
    case 'gu':
        if (p3) {
            log(yellow('npm uninstall ') + magenta(p3) + green(' -g'));
            $(`npm un -g`);
        } else {
            log(red('Provide package name'));
        }
        break;
    case 'gh':
        if (p3 === 'r') {
            await fs.unlink('./token', () => {});
            log(yellow('Token reset'));
        }
        spinner.start(yellow('Loading token...'));
        let data;
        try {
            const filePath = join(import.meta.dirname, 'token');
            data = fs.readFileSync(filePath, 'utf-8');
        } catch (e) {
            data = await wait(yellow('Enter Github API token: '));
            if (typeof data === 'string' && data !== '') {
                await fs.writeFile('./token', data, 'utf8', () => {});
            } else {
                spinner.stop();
                log(red('Input error'));
                break;
            }
        }
        const octokit = new Octokit({
            auth: data
        });
        spinner.start(yellow('Loading watched repos...'));
        const watchedRepos = await octokit.request('GET /user/subscriptions', {
            headers: {
                'X-GitHub-Api-Version': '2026-03-10'
            }
        });
        watchedRepos.data.forEach(async (repo) => {
            const request = `GET /repos/${repo.full_name}/releases/latest`;
            try {
                const resp = await octokit.request(request, {
                    owner: 'OWNER',
                    repo: 'REPO',
                    headers: {
                        'X-GitHub-Api-Version': '2026-03-10'
                    }
                });
                const createdDate = new Date(resp.data.created_at);
                const sevenDays = new Date();
                sevenDays.setDate(sevenDays.getDate() - 7);
                sevenDays.setHours(0, 0, 0, 0);
                let name = '';
                const nameRegex = new RegExp(`^v\\d\.\\d\.\\d`);
                const nameMatch = resp.data.name.trim().match(nameRegex);
                if (nameMatch) {
                    const urlRegex = new RegExp(`\.com\/.*?\/(.*?)\/.*\/(.*)`);
                    const urlMatch = resp.data.html_url.match(urlRegex);
                    if (urlMatch) {
                        name = `${urlMatch[1]} ${urlMatch[2]}`;
                    }
                } else {
                    name = resp.data.name;
                }
                const release = `${name} - ${resp.data.created_at.split('T')[0]}`;
                if (createdDate.getTime() > sevenDays.getTime() && createdDate.getTime() <= Date.now()) {
                    log(green(release));
                } else {
                    log(yellow(release));
                }
            } catch (e) {
                log(red(`${repo.full_name} - No release`));
            }
        });
        spinner.stop();
        break;
    case 'i':
        if (p3) {
            log(yellow('npm install ') + magenta(p3));
        } else {
            log(yellow('npm install'));
        }
        $(`npm i`);
        break;
    case 'ci':
        log(yellow('npm clean-install'));
        $(`npm ci`);
        break;
    case 'id':
        if (p3) {
            log(yellow('npm install ') + magenta(p3) + green(' -D'));
            $(`npm i -D`);
        } else {
            log(red('Provide package name'));
        }
        break;
    case 'un':
        if (p3) {
            log(yellow('npm uninstall ') + magenta(p3));
            $(`npm un`);
        } else {
            log(red('Provide package name'));
        }
        break;
    case 'li':
        log(yellow('npm link && npm ls ') + green('-g'));
        spawn.sync(`npm link`);
        $(`npm ls -g`);
        break;
    case 'ul':
        if (p3) {
            log(yellow('npm unlink ') + magenta(p3) + green(' -g'));
            spawn.sync(`npm unlink -g`);
        } else {
            log(red('Provide package name'));
        }
        break;
    case 'up':
        log(yellow('npm update'));
        $(`npm up -save`);
        break;
    case 'p':
        scripts(true);
        break;
    case 'r':
        if (p3) {
            log(yellow('npm run ') + magenta(p3));
            $(`npm run`);
        } else {
            log(red('Provide script name'));
        }
        break;
    case 's':
        if (scripts().includes('start')) {
            log(yellow('npm run start'));
            $(`npm run start`);
        } else {
            log(yellow('ng s'));
            $(`ng s`);
        }
        break;
    case 't':
        process.stdout.write('\x1B[2J\x1B[3J\x1B[H');
        log(yellow('test ') + magenta(p3 ? p3 : ''));
        if (fs.existsSync('./vitest.config.ts')) {
            spawn.sync('npx vitest run --config vitest.config.ts --no-coverage', args);
        } else {
            spawn.sync(`npm run test`, args);
        }
        fs.readFile(`./.git/HEAD`, { encoding: 'utf-8' }, async function (err, data) {
            const regex = new RegExp(`.*\/(.*)`);
            const match = data.match(regex);
            if (match) {
                log(red('Branch:'), yellow(match[1]));
            }
        });
        break;
    case 'tc':
        process.stdout.write('\x1B[2J\x1B[3J\x1B[H');
        log(yellow('test ') + magenta(p3 ? p3 : ''));
        if (fs.existsSync('./vitest.config.ts')) {
            $(`npx vitest run --config vitest.config.ts`);
        } else {
            $(`npm run test`);
        }
        break;
    case 'v':
        if (p3) {
            fs.readFile(`./package.json`, { encoding: 'utf-8' }, async function (err, data) {
                const jsonData = JSON.parse(data);
                const allDeps = { ...jsonData.dependencies, ...jsonData.devDependencies };
                const deps = Object.keys(allDeps).filter((one) => one.startsWith(p3));
                if (deps.length === 0) {
                    view(p3);
                } else if (deps.length === 1) {
                    view(deps[0]);
                } else {
                    log(red('Multiple dependencies found'));
                    deps.forEach((one, index) => {
                        log(green(index) + yellow(': ') + red(one));
                    });
                    const depStr = await wait(yellow('Enter a number to run: '));
                    if (depStr) {
                        const depNum: number = Number(depStr);
                        view(deps[depNum]);
                    }
                }
            });
        } else {
            log(yellow('ng/nvm version'));
            $(`ng v`);
            $(`nvm list`);
        }
        break;
    case 'vm':
        if (p3) {
            log(yellow('nvm use ') + magenta(p3));
            const resp = spawn.sync(`nvm use ${p3}`, args);
            if (resp.status === 1) {
                await wait(`Press ENTER to install Node ${p3}...`);
                const resp = spawn.sync(`nvm i ${p3}`, args);
                if (resp.status === 1) {
                    log(red('Download failed, check internet connection'));
                    break;
                }
                log(yellow(`Switching to Node ${p3}`));
                spawn.sync(`nvm use ${p3}`, args);
                log(yellow(`Copying reinstall text to clipboard`));
                const child = spawn('clip').stdin;
                child?.write('npm i ng-shortcutter -g');
                child?.end();
            }
        } else {
            log(yellow('nvm list'));
            $('nvm ls');
            const installedNodes = spawn(`nvm ls --json`);
            installedNodes.stdout?.on('data', function (data) {
                const nodes = JSON.parse(data);
                const node = nodes.find((node: any) => node.default);
                $(`nvm ls releases ${node.version.slice(0, 2)} --limit=5`);
            });
        }
        break;
    case 'k':
        const port = p3 ? p3 : await wait(red('Provide port number: '));
        if (port) {
            const regex = new RegExp(`:${port}.* (.+)`);
            const netstat = spawn(`netstat -ano`);
            netstat.stdout?.on('data', function (data) {
                const out = data.toString();
                const match = out.match(regex);
                if (match) {
                    const TASKKILL = spawn(`TASKKILL -F -PID ${match[1]}`);
                    TASKKILL.stdout?.on('data', function (TASKKILLData) {
                        log(TASKKILLData.toString());
                    });
                }
            });
        }
        break;
    case 'l':
        if (scripts().includes('lint')) {
            log(yellow('npm run lint'));
            $(`npm run lint`);
        } else {
            log(yellow('eslint .'));
            $(`eslint .`);
        }
        break;
    case 'nc':
        fs.readdir(`${process.env.LOCALAPPDATA}\\npm-cache\\_npx`, async (err, files) => {
            if (files == undefined || files?.length === 0) {
                log(yellow('No npx cache to delete'));
            } else {
                process.stdout.write(green('Installed npx packages') + grey(' │ '));
                files.forEach((file) => {
                    const data = fs.readFileSync(`${process.env.LOCALAPPDATA}\\npm-cache\\_npx\\${file}\\package.json`, 'utf8');
                    const jsonData = JSON.parse(data);
                    const dependency = Object.keys(jsonData.dependencies)[0];
                    process.stdout.write(yellow(dependency) + grey(' │ '));
                });
                log();
                const response = await wait(red('Delete (y/N)') + ': ');
                if (response === 'y') {
                    fs.rm(`${process.env.LOCALAPPDATA}\\npm-cache\\_npx`, { recursive: true }, (err) => {
                        log(yellow('Npx cache deleted'));
                    });
                }
            }
        });
        break;
    default:
        if (p2) {
            const commands = scripts();
            if (commands.includes(p2)) {
                log(yellow('npm run ') + magenta(p2));
                $(`npm run ${p2}`);
            } else {
                let run: string[] = [];
                commands.forEach((command) => {
                    if (command.startsWith(p2)) {
                        run.push(command);
                    }
                });
                if (run.length === 0) {
                    log(magenta('    ' + p2) + ': ' + grey('script not found'));
                    scripts(true);
                } else if (run.length === 1) {
                    log(yellow('npm run ') + magenta(run[0]));
                    $(`npm run ${run[0]}`);
                } else {
                    log(red('Multiple scripts found'));
                    run.forEach((one, index) => {
                        log(green(index) + yellow(': ') + red(one));
                    });
                    const runStr = await wait(yellow('Enter a number to run: '));
                    if (runStr) {
                        const runNum: number = Number(runStr);
                        log(yellow('npm run ') + magenta(run[runNum]));
                        $(`npm run ${run[runNum]}`);
                    }
                }
            }
        } else {
            instructions();
        }
}

function scripts(show?: boolean, skipLog?: boolean) {
    let commandsArray: string[] = [];
    const jsonString = fs.readFileSync('./package.json', 'utf8');
    const jsonData = JSON.parse(jsonString);
    const scripts: string[] = jsonData.scripts;
    if (scripts) {
        let rows: string[][] = [];
        Object.entries(scripts).forEach((script) => {
            commandsArray.push(script[0]);
            if (show) {
                rows.push([red(script[0]), yellow(script[1])]);
            }
        });
        if (rows.length) {
            CG({
                columns: [red('Command'), yellow('Script')],
                rows: rows,
                options: options
            });
        }
    } else {
        if (!skipLog) {
            log(red('No scripts found\n') + jsonString);
        }
    }
    return commandsArray;
}

function instructions() {
    // prettier-ignore
    log(
        red('ng-shortcutter').padEnd(44) +
            red('i') + grey('│') + yellow('install     ') +
            red('s') + grey('│') + yellow('start     ') +
            red('b') + grey('│') + yellow('build     ') +
            red('t') + grey('│') + yellow('test     ') +
            red('l') + grey('│') + yellow('lint')
    );
    // prettier-ignore
    let rows = [
        [cell('a|af', 'audit (fix)'),              cell('i|ci', '(clean) install', 'pkg?'), cell('g', 'global list')],
        [cell('c', 'cost of dependencies'),        cell('id', 'install', 'pkg -D'),         cell('gi|gu', 'global (un)install', 'pkg')],
        [cell('d', 'unused dependencies'),         cell('un', 'uninstall', 'pkg'),          cell('k', 'kill port')],
        [cell('gc', 'generate component', 'name'), cell('li|ul', '(un)link', 'pkg'),        cell('nc', 'clear npx cache')],
        [cell('o', 'outdated'),                    cell('up', 'npm update'),                cell('v', 'ng/nvm version', 'pkg')],
        [cell('r', 'npm run', 'script'),           cell('p', 'package.json scripts'),       cell('vm', 'nvm install/use', 'version')],
        [cell('t|tc', 'test (coverage)', 'file?'), cell('de', 'dedupe'),                    cell('gh', 'GH latest releases', 'rm?')],
    ];

    const commands = scripts(false, true);
    if (commands.length) {
        if (commands.length < 8) {
            for (let i = 0; i < commands.length; i++) {
                rows[i].push(red(commands[i]));
            }
        } else {
            for (let i = 0; i < 6; i++) {
                rows[i].push(red(commands[i]));
            }
            rows[6].push(red('<MORE>'));
        }
    } else {
        rows[0].push(red('<NONE>'));
    }
    CG({
        columns: [red('General'), red('Package'), red('Global'), green('Scripts')],
        rows: rows,
        options: options
    });
}

function searchInFiles(dir: string, searchText: string) {
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
        const filePath = `${dir}\\${file.name}`;
        if (file.isDirectory()) {
            if (!['.angular', '.git', 'node_modules', 'coverage', 'dist', 'docs'].includes(file.name)) {
                searchInFiles(filePath, searchText);
            }
        } else {
            if (!['package.json', 'package-lock.json'].includes(file.name)) {
                try {
                    const content = fs.readFileSync(filePath, 'utf8');
                    if (content.includes(searchText)) {
                        found = true;
                        break;
                    }
                } catch (err) {
                    log(`Error reading file: ${filePath}`);
                }
            }
        }
    }
}

async function getDirectorySize(dirPath: string) {
    let totalSize = 0;
    async function calculateSize(itemPath: string) {
        const stats = await fs.promises.stat(itemPath);
        if (stats.isFile()) {
            totalSize += stats.size;
        } else if (stats.isDirectory()) {
            const items = await fs.promises.readdir(itemPath);
            await Promise.all(items.map((item) => calculateSize(`${itemPath}\\${item}`)));
        }
    }
    await calculateSize(dirPath);
    return totalSize;
}

function wait(query: string) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    return new Promise((resolve) =>
        rl.question(query, (ans) => {
            rl.close();
            resolve(ans);
        })
    );
}

function audit() {
    spinner.start(yellow('npm audit'));
    const audit = spawn(`npm audit --json`);
    audit.on('error', function () {});
    let first = true;
    audit.stdout?.on('data', function (data) {
        if (first) {
            first = false;
        } else {
            return;
        }
        try {
            const vulnerabilities = JSON.parse(data).vulnerabilities;
            if (!Object.keys(vulnerabilities).length) {
                log(green('found 0 vulnerabilities'));
                spinner.stop();
            } else {
                fs.readFile(`./package.json`, { encoding: 'utf-8' }, async function (err, data) {
                    const rows: string[][] = [];
                    let totalLow = 0;
                    let totalMed = 0;
                    let totalHigh = 0;
                    let totalCritical = 0;
                    const jsonParsed = JSON.parse(data);
                    const dependencies = [...Object.keys(jsonParsed.dependencies), ...Object.keys(jsonParsed.devDependencies)];
                    for (let i in vulnerabilities) {
                        const vuln = vulnerabilities[i];
                        const version = vuln.fixAvailable.version ? `${vuln.fixAvailable.name}: ${vuln.fixAvailable.version}` : '';
                        const vulnName = dependencies.includes(vuln.name) ? grey('-> ') : '';
                        switch (vuln.severity) {
                            case 'low':
                                rows.push([vulnName + green(vuln.name), green(vuln.range), green(version)]);
                                totalLow++;
                                break;
                            case 'moderate':
                                rows.push([vulnName + yellow(vuln.name), yellow(vuln.range), yellow(version)]);
                                totalMed++;
                                break;
                            case 'high':
                                rows.push([vulnName + red(vuln.name), red(vuln.range), red(version)]);
                                totalHigh++;
                                break;
                            default:
                                rows.push([vulnName + magenta(vuln.name), magenta(vuln.range), magenta(version)]);
                                totalCritical++;
                        }
                    }
                    CG({
                        columns: [magenta('Package'), magenta('Affected Range'), magenta('Fix Version')],
                        rows: rows,
                        options: options
                    });
                    log(
                        yellow('Total: ') +
                            green(`${totalLow} low `) +
                            yellow(`${totalMed} medium `) +
                            red(`${totalHigh} high `) +
                            magenta(`${totalCritical} critical`)
                    );
                    spinner.stop();
                });
            }
        } catch (err) {
            if ((err as string).toString().includes('SyntaxError:')) {
                log(red('Too many vulnerabilities to parse, falling back to classic audit...'));
                $(`npm audit`);
            } else {
                log(err);
            }
            spinner.stop();
        }
    });
}

function cell(c1: string, c2: string, c3?: string) {
    return ''.padEnd(5 - c1.length) + red(c1) + grey('│') + yellow(c2) + magenta(c3 ? ' ' + c3 : '');
}

function view(packageName: string) {
    spinner.start(yellow(`npm view ${packageName} versions`));
    spawn('npm', ['view', packageName, 'versions']).stdout?.on('data', function (data) {
        let versions = data
            .toString()
            .replace(/'| |\[|\]|\n/g, '')
            .split(',')
            .filter((version: string) => !['-next.', '-rc.', '-alpha.', '-beta.', '-canary.'].some((ver) => version.includes(ver)));
        const start = versions.length > 99 ? versions.length - 99 : 0;
        process.stdout.write(red(versions[0].replace(/,/g, '')) + grey('│'));
        for (let i = start; i < versions.length - 1; i++) {
            process.stdout.write(yellow(versions[i].replace(/,/g, '')) + grey('│'));
            if (i !== 0 && i % 16 === 0) {
                log();
            }
        }
        log(green(versions[versions.length - 1].replace(/,/g, '')));
        spinner.stop();
    });
}

function color(code: string, text: string | number) {
    return `\x1b[${code}${text}\x1b[0m`;
}
