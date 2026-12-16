import { listenAt, stopServing } from '../scripts/serve.mjs'

export default async function setup(config) {
  const server=await listenAt(Number(new URL(config.projects[0].use.baseURL).port))
  return () => stopServing(server)
}
