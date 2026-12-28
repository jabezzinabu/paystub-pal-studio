/** Saves a file from the page itself, so popup blockers and extensions leave it alone. */
export function saveFile(contents: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Safari is still reading the file right after the click
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
