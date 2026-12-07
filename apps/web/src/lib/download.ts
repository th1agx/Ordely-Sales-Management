export function downloadFile(name: string, extension: string, content: Blob): void {
  const url = URL.createObjectURL(content);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${name.replace(/[^\p{L}\p{N}]+/gu, '-')}.${extension}`;
  anchor.click();
  URL.revokeObjectURL(url);
}
