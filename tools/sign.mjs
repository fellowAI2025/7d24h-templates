#!/usr/bin/env node
// Signs catalog/catalog.v1.json, and catalog/typage-formats.v1.json when there
// is one, with ed25519 over their exact bytes and writes `<file>.sig`
// (base64) next to each. The private key comes only from the
// CATALOG_SIGNING_KEY environment variable (PKCS#8 PEM, a CI secret). The
// desktop app ships the public key and ignores a catalog that fails to
// verify.
//
//   CATALOG_SIGNING_KEY="$(cat key.pem)" node tools/sign.mjs
//   node tools/sign.mjs --verify [--public-key catalog/catalog-signing.pub.pem]
import { createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { REPO_ROOT, ToolError, parseArgs, rel, run } from './lib/common.mjs';

const SIGNED = ['catalog.v1.json', 'typage-formats.v1.json']
  .map(name => path.join(REPO_ROOT, 'catalog', name))
  .filter((file, index) => index === 0 || existsSync(file));
const PUBLIC_KEY = path.join(REPO_ROOT, 'catalog', 'catalog-signing.pub.pem');

run(async () => {
  const { options } = parseArgs(process.argv.slice(2), {
    verify: 'boolean',
    'public-key': 'string',
  });
  if (options.verify) {
    const key = createPublicKey(readFileSync(options['public-key'] ?? PUBLIC_KEY));
    for (const file of SIGNED) {
      const signature = Buffer.from(readFileSync(`${file}.sig`, 'utf8').trim(), 'base64');
      if (!verify(null, readFileSync(file), key, signature)) throw new ToolError(`${rel(file)}.sig: does not verify`);
      console.log(`${rel(file)}.sig: verifies`);
    }
    return;
  }
  const pem = process.env.CATALOG_SIGNING_KEY;
  if (!pem) throw new ToolError('CATALOG_SIGNING_KEY is not set');
  const key = createPrivateKey(pem);
  if (key.asymmetricKeyType !== 'ed25519') throw new ToolError('CATALOG_SIGNING_KEY must be an ed25519 key');
  for (const file of SIGNED) {
    writeFileSync(`${file}.sig`, `${sign(null, readFileSync(file), key).toString('base64')}\n`);
    console.log(`signed ${rel(file)}`);
  }
});
