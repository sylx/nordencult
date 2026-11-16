import type { GameState } from '../game'

/**
 * Saves as files: written out (a download) and read back (a file picked), by the debug console (save export, save
 * import), for keeping a state a bug shows in and making the fixtures of the tests. The file is the game as it is,
 * one save as plain JSON (exportSave); loadSave reads it, as it reads a slot
 */
export interface SaveFiles {
  /** Hands the text to the player as a file of that name */
  write: (name: string, text: string) => void
  /** Asks for a file and gives its text; null when none was picked */
  pick: () => Promise<string | null>
}

const two = (value: number) => String(value).padStart(2, '0')

/** e.g. nordencult-t012-20261116-0930.json: the turn, and when it was written (local time) */
export const saveFileName = (state: Pick<GameState, 'turn'>, now = new Date()): string =>
  `nordencult-t${String(state.turn).padStart(3, '0')}-${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}.json`

/** The browser's: a download, and its file picker (which opens only from a click or a key: call pick right in its handler) */
export const browserFiles: SaveFiles = {
  write(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    // The download has the blob by now
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  },
  pick: () => new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json,text/plain'
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) resolve(null)
      else file.text().then(resolve, () => resolve(null))
    })
    input.addEventListener('cancel', () => resolve(null))
    input.click()
  }),
}
