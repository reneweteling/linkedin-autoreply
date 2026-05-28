import { chromium } from 'playwright';
import path from 'path';
import os from 'os';

const USER_DATA_DIR = path.join(os.homedir(), '.linkedin-cli-profile');

// ── Selectors (pas hier aan als LinkedIn de UI wijzigt) ──
const SEL = {
  convoItem: '.msg-conversations-container__convo-item',
  convoName: '.msg-conversation-listitem__participant-names',
  convoSnippet: '.msg-conversation-card__message-snippet',
  unreadBadge: '.notification-badge--show',
  messageEvent: '.msg-s-event-listitem',
  messageList: '.msg-s-message-list__event',
  msgSender: '.msg-s-message-group__name',
  msgBody: '.msg-s-event-listitem__body',
  composeBox: '.msg-form__contenteditable',
  sendButton: '.msg-form__send-button:not([disabled])',
};

export async function launch({ headless = false } = {}) {
  const ctx = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless,
    viewport: { width: 1280, height: 900 },
    args: ['--disable-blink-features=AutomationControlled'],
  });
  const page = ctx.pages()[0] || (await ctx.newPage());
  return { ctx, page };
}

export async function ensureLoggedIn(page) {
  await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded' });
  if (page.url().includes('/login') || page.url().includes('/checkpoint')) {
    console.log('\nLog handmatig in (incl. 2FA) in het browservenster.');
    console.log('Wacht tot je je feed ziet, dan gaat het script automatisch verder...\n');
    await page.waitForURL('**/feed/**', { timeout: 0 });
  }
}

// Scroll de inbox tot de lijst niet meer groeit.
async function scrollUntilStable(page, { maxScrolls = 60 } = {}) {
  let lastCount = 0;
  let stableRounds = 0;
  for (let i = 0; i < maxScrolls; i++) {
    const items = await page.$$(SEL.convoItem);
    if (items.length === lastCount) {
      stableRounds++;
      if (stableRounds >= 3) return;
    } else {
      stableRounds = 0;
      lastCount = items.length;
    }
    await page.$$eval(SEL.convoItem, (nodes) => {
      if (nodes.length) nodes[nodes.length - 1].scrollIntoView({ block: 'end' });
    });
    await page.waitForTimeout(700);
  }
}

export async function listConversations(page, { onlyUnread = false, limit = null } = {}) {
  // Gebruik LinkedIn's eigen filter. Met ?filter=unread is alles in de lijst per
  // definitie ongelezen, dus geen badge-detectie of heuristiek nodig.
  const url = onlyUnread
    ? 'https://www.linkedin.com/messaging/?filter=unread'
    : 'https://www.linkedin.com/messaging/';
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // Lijst kan leeg zijn (bv. 0 ongelezen). Niet wachten op selector dan.
  const firstItem = await page.$(SEL.convoItem);
  if (!firstItem) return [];

  await scrollUntilStable(page);

  const max = limit ?? Number.MAX_SAFE_INTEGER;
  const convos = await page.$$eval(
    SEL.convoItem,
    (nodes, args) => {
      const out = [];
      for (let i = 0; i < Math.min(nodes.length, args.max); i++) {
        const n = nodes[i];
        const name = n.querySelector(args.nameSel)?.textContent?.trim() || 'Onbekend';
        const snippet = n.querySelector(args.snippetSel)?.textContent?.trim() || '';
        const href = n.querySelector('a[href*="/messaging/thread/"]')?.getAttribute('href') || '';
        const m = href.match(/\/messaging\/thread\/([^/?#]+)/);
        const threadId = m ? m[1] : null;
        out.push({ index: i, name, snippet, threadId });
      }
      return out;
    },
    { max, nameSel: SEL.convoName, snippetSel: SEL.convoSnippet }
  );
  // Met filter=unread weten we dat alles unread is.
  return convos.map((c) => ({ ...c, unread: onlyUnread }));
}

export async function openByIndex(page, index) {
  const items = await page.$$(SEL.convoItem);
  if (!items[index]) throw new Error(`Conversatie index ${index} niet gevonden`);
  await items[index].click();
  await page.waitForSelector(SEL.messageList, { timeout: 15000 });
  await page.waitForTimeout(900);
}

export async function openByThreadId(page, threadId) {
  await page.goto(`https://www.linkedin.com/messaging/thread/${threadId}/`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForSelector(SEL.messageList, { timeout: 15000 });
  await page.waitForTimeout(900);
}

export function currentThreadId(page) {
  const m = page.url().match(/\/messaging\/thread\/([^/?#]+)/);
  return m ? m[1] : null;
}

// Leest de berichten in de momenteel geopende conversatie.
export async function readMessages(page, count = 15) {
  const msgs = await page.$$eval(
    SEL.messageEvent,
    (nodes, sel) =>
      nodes
        .map((n) => ({
          sender: n.querySelector(sel.msgSender)?.textContent.trim() || '',
          body: n.querySelector(sel.msgBody)?.textContent.trim() || '',
        }))
        .filter((m) => m.body),
    { msgSender: SEL.msgSender, msgBody: SEL.msgBody }
  );
  return msgs.slice(-count);
}

// Verstuurt een antwoord in de momenteel geopende conversatie.
export async function sendReply(page, text) {
  const box = await page.waitForSelector(SEL.composeBox, { timeout: 10000 });
  await box.click();
  await page.keyboard.type(text, { delay: 25 }); // menselijk tempo
  await page.waitForTimeout(400);
  await page.click(SEL.sendButton);
  await page.waitForTimeout(1200);
}
