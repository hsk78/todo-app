const { app, BrowserWindow } = require('electron');
const path = require('path');

function createWindow() {
  const win = new BrowserWindow({
    width: 860,
    height: 920,
    minWidth: 420,
    minHeight: 600,
    title: '오늘의 할 일',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  // 빌드된 dist/index.html이 있으면 로드하고, 없으면 preview.html 로드
  const distIndex = path.join(__dirname, 'dist', 'index.html');
  const previewHtml = path.join(__dirname, 'preview.html');
  const fs = require('fs');

  if (fs.existsSync(distIndex)) {
    win.loadFile(distIndex);
  } else {
    win.loadFile(previewHtml);
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
