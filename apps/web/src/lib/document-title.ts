/**
 * Writes the title of the tab when it is not there yet. The browser gives a title back without spaces at its ends and
 * with one space where several stood, so the text is brought into that form first: compared as it is, "Rossi  S.p.A."
 * would never be found equal, and an observer that writes it again after every change would never come to an end.
 */
export function showTitle(document: { title: string }, title: string) {
  const text = title.replace(/[\t\n\f\r ]+/g, ' ').trim();
  if (document.title !== text) {
    document.title = text;
  }
}
