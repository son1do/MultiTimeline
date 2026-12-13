import { contextBridge, ipcRenderer } from 'electron';
import type { DesktopBridge, WorkspaceState } from '../shared/types';

const desktopBridge: DesktopBridge = {
  loadWorkspace: () => ipcRenderer.invoke('workspace:load'),
  saveWorkspace: (state: WorkspaceState) => ipcRenderer.invoke('workspace:save', state),
  clearAccountSession: (partition: string) => ipcRenderer.invoke('session:clear', partition),
  openExternal: (url: string) => ipcRenderer.invoke('shell:openExternal', url),
  getPlatform: () => process.platform,
};

contextBridge.exposeInMainWorld('desktop', desktopBridge);
