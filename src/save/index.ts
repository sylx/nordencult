// Saving and loading the game: the save's shape, the storage, the slots and the autosave
export { SAVE_VERSION, type SaveMeta, type SlotId } from './format'
export { browserStorage, memoryStorage, STORAGE_PROBLEMS, type SaveStorage, type StorageProblem } from './storage'
export {
  clearAuto, deleteSave, exportSave, hasAuto, listSaves, loadSave, MANUAL_SLOTS, readAuto, readSave, SAVE_CAPACITY, savesSize, writeSave,
  type SaveEntry, type SaveResult,
} from './slots'
export { reconcile, saveProblems } from './validate'
export { migrate, MIGRATIONS, type Migration } from './migrate'
export { pack, unpack } from './codec'
export { startAutosave, AUTOSAVE_DELAY_MS } from './autosave'
export { AUTOSAVE_OFF, autosaveOffSearch, isDebugStart, startSession, type Session } from './session'
export { browserFiles, saveFileName, type SaveFiles } from './file'
