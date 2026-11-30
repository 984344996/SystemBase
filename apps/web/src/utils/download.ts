/**
 * 浏览器端下载（全站唯一实现）：
 *   - saveBlob     接口返回的 Blob（文件下载、日志下载）
 *   - downloadText 前端生成的文本内容（CSV 导出）
 * 需要带 Authorization 头的下载，先用 request（responseType: "blob"）拿到 Blob 再调 saveBlob，
 * 不要把 token 拼进 URL。
 */

/** 把 Blob 保存为文件 */
export function saveBlob(blob: Blob, filename: string) {
  // 先取到当前的 revokeObjectURL：延迟回收时环境可能已变化（如测试结束后恢复了全局 URL）
  const revoke = URL.revokeObjectURL.bind(URL);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  // 延迟回收：部分浏览器（旧版 Safari / Firefox）click 后立即回收会取消下载
  setTimeout(() => revoke(url), 30_000);
}

/** 把文本内容保存为文件（默认 CSV） */
export function downloadText(content: string, filename: string, type = "text/csv;charset=utf-8") {
  saveBlob(new Blob([content], { type }), filename);
}
