#!/usr/bin/env node
import { confirm } from '@inquirer/prompts';
import pc from 'picocolors';
import {
  launch,
  ensureLoggedIn,
  listConversations,
  openByIndex,
  openByThreadId,
  currentThreadId,
  readMessages,
  sendReply,
} from './linkedin.js';
import { writeMarkdown, parseMarkdown, MD_PATH } from './mdfile.js';

const cmd = process.argv[2];

async function doLogin() {
  const { ctx, page } = await launch();
  await ensureLoggedIn(page);
  console.log(pc.green('✓ Ingelogd en sessie opgeslagen.'));
  await ctx.close();
}

async function doFetch() {
  const { ctx, page } = await launch();
  await ensureLoggedIn(page);
  console.log('Ongelezen conversaties ophalen...');
  const convos = await listConversations(page, { onlyUnread: true });

  if (convos.length === 0) {
    console.log(pc.yellow('Geen ongelezen gesprekken gevonden.'));
    await ctx.close();
    return;
  }

  console.log(pc.dim(`${convos.length} ongelezen gevonden, berichten lezen...`));
  for (const c of convos) {
    process.stdout.write(`  • ${c.name}\n`);
    if (c.threadId) {
      await openByThreadId(page, c.threadId);
    } else {
      // Fallback: thread-link niet gevonden in lijst, klik via index.
      await openByIndex(page, c.index);
      c.threadId = currentThreadId(page);
    }
    c.messages = await readMessages(page);
  }

  const p = await writeMarkdown(convos);
  await ctx.close();
  console.log(pc.green(`\n✓ ${convos.length} gesprekken geschreven naar:`));
  console.log(`  ${p}`);
  console.log(pc.dim('\nNeem messages.md door, haal weg wat je niet wil versturen, dan: ./start.sh send'));
}

async function doSend() {
  const replies = (await parseMarkdown()).filter((r) => r.reply.length > 0);
  if (replies.length === 0) {
    console.log(pc.yellow('Geen ingevulde antwoorden gevonden in messages.md.'));
    return;
  }

  const missingThread = replies.filter((r) => !r.threadId);
  if (missingThread.length) {
    console.log(pc.yellow(`Let op: ${missingThread.length} gesprek(ken) zonder thread-ID, die worden overgeslagen:`));
    for (const r of missingThread) console.log(pc.dim(`  • ${r.name}`));
  }
  const sendable = replies.filter((r) => r.threadId);

  if (sendable.length === 0) {
    console.log(pc.red('Geen verzendbare antwoorden over. Run eerst opnieuw fetch.'));
    return;
  }

  console.log(pc.bold(`\n${sendable.length} antwoord(en) klaar om te versturen:\n`));
  for (const r of sendable) {
    const preview = r.reply.length > 90 ? r.reply.slice(0, 90) + '…' : r.reply;
    console.log(`  • ${pc.cyan(r.name)}`);
    console.log(`    ${pc.dim(preview)}`);
  }
  console.log();

  const ok = await confirm({ message: 'Alles versturen?', default: false });
  if (!ok) {
    console.log(pc.dim('Geannuleerd.'));
    return;
  }

  const { ctx, page } = await launch();
  await ensureLoggedIn(page);

  let sent = 0;
  for (const r of sendable) {
    process.stdout.write(`→ ${r.name}... `);
    try {
      await openByThreadId(page, r.threadId);
      await sendReply(page, r.reply);
      console.log(pc.green('✓'));
      sent++;
    } catch (e) {
      console.log(pc.red(`✗ ${e.message}`));
    }
  }

  await ctx.close();
  console.log(pc.green(`\nKlaar. ${sent}/${sendable.length} verzonden.`));
  console.log(pc.dim(`Tip: verwijder ${MD_PATH} na gebruik (bevat privé-data).`));
}

const commands = { login: doLogin, fetch: doFetch, send: doSend };

if (!commands[cmd]) {
  console.log(`Gebruik: node cli.js <command>

  login   Eenmalig handmatig inloggen (sessie opslaan)
  fetch   Alle ongelezen conversaties ophalen → messages.md
  send    Ingevulde antwoorden uit messages.md versturen (één bulk-confirm)
`);
  process.exit(1);
}

commands[cmd]().catch((e) => {
  console.error(pc.red('Fout:'), e);
  process.exit(1);
});
