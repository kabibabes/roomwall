/* The sheet that covers Roomwall while it is hidden: an invented office budget. Nothing on it is real. */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// What each line costs in a month, and by how much that goes up and down.
const LINES = [['Rent', 2400, 0], ['Electricity', 310, 12], ['Water', 64, 2], ['Internet and phone', 145, 0], ['Cleaning', 280, 0], ['Office supplies', 120, 9], ['Printing', 85, 6],
  ['Postage', 40, 3], ['Coffee and water', 95, 4], ['Software', 460, 0], ['Insurance', 215, 0], ['Repairs', 130, 14], ['Travel', 350, 31], ['Training', 180, 15], ['Accounting', 240, 0]];
const LEFT = 2;     // columns before the months: the row numbers and the names of the lines
export const NAME = `Office budget ${new Date().getFullYear()}`;

const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const sum = (list) => list.reduce((a, b) => a + b, 0);
const money = (n) => n.toLocaleString('en');

function lines() {
  const costs = LINES.map(([, usual, step], i) => MONTHS.map((_, m) => usual + step * (((i * 7 + m * 5) % 11) - 5)));
  const totals = MONTHS.map((_, m) => sum(costs.map((c) => c[m]))), year = sum(totals), budget = Math.ceil(year / 1000) * 1000 + 1000;
  const across = (name, list) => [name, ...list.map(money), money(sum(list))];
  return [[NAME], [], ['Item', ...MONTHS, 'Total'], ...LINES.map(([name], i) => across(name, costs[i])), across('Total', totals), [],
    ['Budget for the year', money(budget)], ['Left over', money(budget - year)]];
}

/* Returns the dialog. back() runs when the sheet's icon is pressed. */
export function makeSheet(back) {
  const text = lines(), strong = [0, 2, 3 + LINES.length];
  const cols = Math.max(20, Math.ceil(screen.width / 80)), rows = Math.max(60, Math.ceil(screen.height / 24));
  const count = (n, make) => Array.from({ length: n }, (_, i) => make(i)).join('');
  const sheet = document.createElement('dialog');
  sheet.className = 'sheet';
  sheet.setAttribute('aria-label', NAME);
  sheet.setAttribute('closedby', 'none');
  sheet.innerHTML = `<header>
    <button type="button" class="sheet-back" aria-label="Go back to Roomwall"><img src="${new URL('sheet.svg', import.meta.url)}" alt="" width="28" height="28"></button>
    <div><strong>${NAME}</strong><p>${['File', 'Edit', 'View', 'Insert', 'Format', 'Data', 'Help'].map((w) => `<span>${w}</span>`).join('')}</p></div>
    <button type="button" class="sheet-theme" aria-label="Light or dark sheet" title="Light or dark sheet">◐</button></header>
    <p class="sheet-line"><output></output><i>fx</i><output></output></p>
    <div class="sheet-cells" tabindex="0" autofocus><table><colgroup><col class="n"><col class="wide">${count(cols - 1, () => '<col>')}</colgroup>
      <thead><tr><th></th>${count(cols, (c) => `<th>${letter(c)}</th>`)}</tr></thead>
      <tbody>${count(rows, (r) => `<tr${strong.includes(r) ? ' class="strong"' : ''}><th>${r + 1}</th>${count(cols, (c) => `<td>${text[r]?.[c] ?? ''}</td>`)}</tr>`)}</tbody></table></div>
    <footer><b>Budget</b><span>Suppliers</span><span>Notes</span><p></p></footer>`;
  const [place, value] = sheet.querySelectorAll('output'), body = sheet.querySelector('tbody');
  let on;
  const pick = (cell) => {
    on?.classList.remove('on');
    on = cell;
    on.classList.add('on');
    place.textContent = letter(on.cellIndex - 1) + on.parentNode.rowIndex;
    value.textContent = on.textContent;
  };
  pick(body.rows[3].cells[LEFT]);
  sheet.addEventListener('click', (e) => {
    if (e.target.closest('.sheet-back')) back();
    else if (e.target.closest('.sheet-theme')) window.sheetTheme.toggle();     // dark follows the device until this picks the other one
    else if (e.target.closest('td')) pick(e.target.closest('td'));
  });
  /* The arrow keys move the marked cell. */
  sheet.move = (across, down) => {
    const cell = body.rows[on.parentNode.rowIndex - 1 + down]?.cells[on.cellIndex + across];
    if (cell?.tagName !== 'TD') return;
    pick(cell);
    cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  return sheet;
}
