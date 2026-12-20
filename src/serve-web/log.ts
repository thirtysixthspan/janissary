// CPython's `http.server` log lines: `<client> - - [<date>] <message>`, with control characters in
// the message escaped so a request line cannot drive the terminal the server writes to.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(value: number, width = 2): string {
  return String(value).padStart(width, '0');
}

// `log_date_time_string`: `dd/Mon/yyyy hh:mm:ss` in local time.
export function logDate(date: Date): string {
  return `${pad(date.getDate())}/${MONTHS[date.getMonth()]}/${pad(date.getFullYear(), 4)} `
    + `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function isControl(code: number): boolean {
  return code < 0x20 || (code >= 0x7F && code < 0xA0);
}

// `_control_char_table`: C0 and C1 controls and DEL become `\xHH`, and `\` becomes `\\`.
export function escapeControl(text: string): string {
  let escaped = '';
  for (const character of text) {
    const code = character.codePointAt(0)!;
    if (character === '\\') escaped += String.raw`\\`;
    else if (isControl(code)) escaped += String.raw`\x${code.toString(16).padStart(2, '0')}`;
    else escaped += character;
  }
  return escaped;
}

export function logLine(address: string, message: string, date: Date): string {
  return `${address} - - [${logDate(date)}] ${escapeControl(message)}\n`;
}

export function requestMessage(requestLine: string, status: number): string {
  return `"${requestLine}" ${status} -`;
}

export function errorMessage(status: number, message: string): string {
  return `code ${status}, message ${message}`;
}

export function startupLine(port: number): string {
  return `Serving HTTP on 0.0.0.0 port ${port} (http://0.0.0.0:${port}/) ...\n`;
}
