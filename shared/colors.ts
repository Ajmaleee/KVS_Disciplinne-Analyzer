/** One stable colour per category everywhere (dashboard, PDF, email). Standard categories have fixed colours. */
const FIXED: Record<string, string> = {
  'Improper hair': '#F2B705', 'Improper haircut': '#23272B', 'Improper footwear': '#5B8A8A', 'Missing ID card': '#A4533B',
  Other: '#B8B3A7', 'Not readable': '#B8B3A7',
};
const EXTRA = ['#7A8F3B', '#7B6BA8', '#C77B30', '#4F7CAC', '#8C6D62', '#6B7280', '#B88A00'];
export function categoryColor(name: string): string {
  if (FIXED[name]) return FIXED[name];
  let h = 5381; for (const c of name) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0;
  return EXTRA[h % EXTRA.length];
}
