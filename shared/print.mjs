// Printing helpers for the demos: a heading, a line, and the API's own log lines, indented.
export const say = (s = '') => console.log(s);
export const head = (s) => { say(); say(s); say('─'.repeat(s.length)); };
export const logLine = (line) => say(`    API log:  ${line}`);
