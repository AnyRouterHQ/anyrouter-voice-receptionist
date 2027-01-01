import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises"
import { join } from "node:path"

export async function openStore(folder = "data") {
  await mkdir(folder, { recursive: true })
  const file = join(folder, "bookings.json")
  const bookings = await readFile(file, "utf8").then(JSON.parse, (error) => {
    if (error.code === "ENOENT") return []
    throw error
  })
  return {
    bookings,
    async save() {
      await writeFile(`${file}.tmp`, JSON.stringify(bookings, null, 1))
      await rename(`${file}.tmp`, file)
    },
    logCall: (summary) => appendFile(join(folder, "calls.log"), `${new Date().toISOString()} ${summary}\n`),
  }
}
