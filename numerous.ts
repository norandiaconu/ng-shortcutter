#!/usr/bin/env node
import { spawn, spawnSync } from 'child_process';

let commands = [];
if (process.argv[3]) {
    for (let i = 2; i < process.argv.length; i++) {
        commands.push(`n ${process.argv[i]}`);
    }
} else {
    const p2 = process.argv[2];
    for (let i = 0; i < p2.length; i++) {
        commands.push(`n ${p2.charAt(i)}`);
    }
}
commands.forEach((command) => {
    let child;
    if (process.argv[2].charAt(0) === 'i') {
        child = spawnSync(command, { stdio: 'inherit', shell: true });
    } else {
        child = spawn(command, { stdio: 'inherit', shell: true });
        const red = (text: string | number) => `\x1b[31m${text}\x1b[0m`;
        child.stdout?.on('data', (data) => {
            console.log(`${red(`[${command}]:`)} ${data.toString().trim()}`);
        });
        child.stderr?.on('data', (data) => {
            console.error(`${red(`[${command} ERROR]:`)} ${data.toString().trim()}`);
        });
        child.on('close', (code) => {
            console.log(`${red(`[${command}]:`)} Exited with code ${code}`);
        });
    }
});
