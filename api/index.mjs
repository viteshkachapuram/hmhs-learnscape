import { handleRequest } from '../app/server.mjs';

export default async function handler(req, res) {
  return handleRequest(req, res);
}
