/** Bytes as people read them: "2.6 KB", "42 KB". */
export const kb = (bytes: number) => `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
