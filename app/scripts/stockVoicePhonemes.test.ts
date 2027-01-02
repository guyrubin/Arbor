import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIBRARY_BOOKS, STOCK_LIBRARY_BOOK_IDS } from "../src/lib/library/books";
import { bookNarrationFiles, sharedNarrationShipped, VOICE_FOLDERS } from "../src/lib/library/narrationFiles";

const dictionary: Record<string, string> = JSON.parse(
  readFileSync(join(__dirname, "stock-voices", "hebrew.json"), "utf8"),
);

// Match render-stock-voices.py::phrases: the renderer looks up exact, normalized
// Hebrew sentences, not whole pages. This guard requires no model or audio calls.
function phrases(text: string): string[] {
  return text.replace(/[״“”"]/g, "").replace(/’/g, "'").replace(/…/g, ".")
    .replace(/[\u0591-\u05bd\u05bf-\u05c7]/g, "").trim().split(/(?<=[.!?])\s+/);
}

describe("stock Hebrew narration · phoneme source (B-BOOK-84)", () => {
  it("never writes ASCII g into the Hebrew phoneme dictionary", () => {
    const affected = Object.entries(dictionary).filter(([, value]) => value.includes("g"));
    expect(affected.map(([sentence]) => sentence)).toEqual([]);
  });

  for (const id of STOCK_LIBRARY_BOOK_IDS) {
    it(id + " resolves every shipped Hebrew recording to a nonempty IPA source", () => {
      const book = LIBRARY_BOOKS[id];
      const shipped = sharedNarrationShipped(book);
      let checked = 0;
      for (const folder of VOICE_FOLDERS) {
        if (!folder.startsWith("he")) continue;
        for (const { file, text } of bookNarrationFiles(book, folder)) {
          if (!shipped[folder].includes(file)) continue;
          for (const sentence of phrases(text)) {
            const value = dictionary[sentence];
            const label = id + "/" + folder + "/" + file + ": " + sentence;
            expect(typeof value === "string" && value.trim().length > 0, label).toBe(true);
            expect(value, label).not.toContain("g");
          }
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(0);
    });
  }
});

/**
 * One-off B-BOOK-84 repair inventory, pinned to the pre-fix dictionary blob
 * fe40aa7b6903ce47597008c99f9da9b379593488 (Arbor a821715eca16f1fca03d5e42ec2ac941fe69d0bd).
 * SHA-256 of the 86 normalized public-stock sentence keys whose IPA contained
 * ASCII g. Keep this audit until the affected recordings have been repaired.
 * No speech synthesis or private narration is invoked.
 */
const preFixAffected = new Set([
  "03a626e0ca42c4a767b27a711ec8045ee55b737ffcdc1c0859bdf7deb6e18ad7",
  "07b977e964bfdb57bec6eb3368bce3169c7b30f5b64d30783c36f8496e39e1f5",
  "0e25843137cf4925937db38c012657f5d5648ddc2cc6567e4347ef88d423a8c0",
  "146a87add3554eba4882e22f2abef9dceab6e3e28e104fd6d41e0cf67873b9b0",
  "1fe33043e862c6e450071fa7a3beeac87117e654eff03e274dee5ed2075ce274",
  "20c162422fe03441b36574eac00c9c8c538687d952b47d076efdd30fe51f9f8b",
  "2102b9e8e2b378df8252c592356be3dc25bb6639083a65c2a6b7b9c26be174f0",
  "237568238ac59434c673b712dd59e8dd2d22f590e0cc3b276d06894110e86e7d",
  "252ba03478ca9fd5230b8ec638fab58496b50ff156f6d6e46ae82f6ac890dbc5",
  "2774ae6dfe09ee449872f604db9d325f0601979879c0262aabc07a1e0d68d0f1",
  "2a672109683b6da0aa6cec6ab879fccf4717e08c51ec9e28936df49e2ba3725d",
  "2db773fdba72460c21b40cfc3a3d91450a13c84f039595c806c2844c098dbecb",
  "2e8f7d6d55c65864967cd96978d3fc9410e8fc0aa1973198e6a2e3e1f3368dd2",
  "2f3fd4ab7b0342a3220d12d97042889fb6772fb72b12d7b665b909d0b95fc412",
  "30f773e4df488a75b68b9d51cad2aca11521d7c48b7d9901941f5eaa610b74c9",
  "32384b0b8858d6b2aa156e1e6784f12146671bc92af7fefd9ef4e5f406129e7b",
  "32a4dcd090268064f367500939e4f1e3a2703714ec6bf952c5eb3de9d1ad3b7a",
  "32e4dd078ccd81a74bdd85d9dfbe775f2c95292cb7c3295a690567e431687f29",
  "33c974d22871c352484d955b442089541d008d74726350969c3462bed736eae0",
  "388e859f986fac0ce385d988de2651fc479e29b98edd53bf93264fa07cbf2539",
  "398a54978a498becc7a6b262f47498d61cd0dfc91516a79f60683330be3eff7e",
  "4004198eef213bc4f9c658e586b6cba4f1a5615e384a9e4ac138c3dd15252c09",
  "40a886c1dc89eed6acf26e449db380b9d2d857d5f2531f5b0b68aed7825cf4a9",
  "441077bc2a0d26c8eaa4ed8421f8c04a6d40208cdc4a303437e7723e420d47a8",
  "4a8e590f4495f1b6ca0a84dbb36cb7e8f46999fa644b97ba51221a3d2dca7b36",
  "4b16da78cedad06fc38562489d4f7dd121da82cdb47d194cf7524f3b314eeb36",
  "51963ad7bbd7e778a1abc9dc51b80651a336ac16a4d32cb8975fceefd0ccc63f",
  "55a4ac9286d1a53637f4cb24ed0e200bac6143cf91620599280b74afbee8aed8",
  "56012c9dba1e8174545a14f9ed79352414f88218f1675e9bb486d5c668d8b7af",
  "59959eaa66440bb583789c955ab1c2ed50e118772449bca6c8bac8d3a4f9a41f",
  "5d4b1f49206e7e393ab7d12d895fdaae6fe707b46198df9fa419b701cdb93b92",
  "60583b8e642b4ff5b718a1a28644d1a444f0888c321a3e8addcd034ff2ebe7f5",
  "609906ba439e8f70de1e0e65d018b63e00c80c190c79ef9bfe7e93e8d254417c",
  "61e7cc9055f560ea2b9d282965c38ea852bcbee218606c1a0274c0fef9511e92",
  "648f7427a08a62c63d7b10f58fe1011ad295b865733251a707afc09ff7f38982",
  "65802e17178b80587f9478ecfdb1310177a4943a24466e72d9839db2e2b45969",
  "659b5bd8b2ed9c54c92289f8ff69adce7cc4426ad519400f81139e14d274a3a5",
  "66b3f982d4c866c29c8bd6823f4919bca28c80be201c171b1e57930b3769ee56",
  "6755d423b14d05647e21c00e1a43e428953a4f9fbd2c13bfe05f55b8518cc9c4",
  "697a3b6b8a26aaca27712d3f8a08c07f87e0f13bd27077a3994eef5891302638",
  "6a1835fc32955f5f6f78c9e385f4ed61e677b263d704801f2b32946f16d609d0",
  "6d79baef76251168fa80163fa4b9dfba2e1490f224daca2ba175f2fe2e031c47",
  "6f2cb14e4d56460861c9441c38d34111bd74f2a37713a7b3669906b9cd7e8815",
  "6f2da36b0306bd9153605623ff6d4cbabc1dbe4172dbe3ec8c602cf9e07e637c",
  "703c7ae4e90cf1163031d5407c58441ab83c327ff6a5941b00588ffec92d3247",
  "70f066c1ac647713a4404bb9e9093eafc251e92623e8ceb14ed94b25ff5d042b",
  "77c1a6dc78c97ca4faf215212c4db1edf318f4579226c67d2bddce09ea64b1fa",
  "7b0277891a1dcf6ecf6c69ff817d0b510cbf74a9ef1d78e413f4078915090a55",
  "826f27d5dbf691bd82adc576c3088f7ccf6eb48168f258160b6e15735978773e",
  "85b9389d4adeda818b59b63d2f8cc58913b6a4937288b0f0a4b795d9880c1f6a",
  "85e8f4b7867552ff44c7eeaa356bb6635b5e6f04a4399158270b8726cb9d8b63",
  "882974260172289d1b5b0cd05614c964833e7908d625d0a0e22fce1f2c041f7e",
  "8ae0126227e8ed5d93d3a92411e00174c62ff3dfb3b0adc1320f2c29c6d969b9",
  "8b90e9815427b47126880066a447d5184a8fb2bacc2d3baa0a808f1f847703fa",
  "8bf27c8b077e9d0edf0fb50f9f33325451498af7b93bddbed35e8fb53bb161aa",
  "8e32f5f8f9a3efe04b71854b2d4ffc29debcae5967ad01f706af670212d30511",
  "905807f43d2d7a9b9351adf6ca82f9547f724b7deb8fd322062d28d578ea3842",
  "97529db2b16a42dcb2fbe6fea8fca8c2d2c3e57125920e7b13029bccad8041a6",
  "9aa39e40de04265c87fd5c5551e17fb5311d437ed1e2edc9711747a179e8b5bf",
  "9d6d4513bc121886a4f23508ad2f3d0e0410eee6f9a08aa75f63ba35f2d7a53c",
  "a19260682b55e72ab1c3bb9800d280d94d4c04510beb922b23bed5c4417e37cc",
  "a3d07701e303d305b4a04f9ae2435bcc4467fa295c1dc88dc64861d72051080d",
  "a65c172e9a4b8b2a1de65ce2fd8a8247c297840ee9115b07b679a131bb200a2c",
  "b20f83e4234d4b71dc29016ca6060e3c2fdbc2c15c9fe21737a29ea0e98fdf6d",
  "b62d84a197d3eec193c7894d81da6cf616868d8c581d5f9af5bb5d53fb537317",
  "b941865cf7b7bcc9ea287179310e489b0212574b3c9cad5d85d43392c53e969d",
  "bcac72b8dec60023ca228f6ab9fe26906fec105046634061d6f3e70369b89cf1",
  "be0a6ac7fcf82d5e2b1fe9e53bc7e91f104c30fd3bfa67e98fdbc4abcf268037",
  "be2a1a1691350db5d1d2025f040a5f2eeecb554725d12f04d8eb7c0149255654",
  "bf22ec94ca04ba2cfee02940808ec290105ca1c2680b84187b0d28db7aaf3ace",
  "c365c2092509cbbec31515ff81efde2619cbf06de18d63278f4799bff57c78a7",
  "c8d37b7a7e0b2192e244fd0915e44e31241e6f4d42a7f6b02239f6de69c19722",
  "c8ffee44ab860f537b930cba245181e23594919aa19781371a32db6d1ac6aa3f",
  "c953629004c4f46427345cdacb651ce3845ed982de34e487fdcb6a0a298aa14b",
  "c9e0c5935614f6471fc4faf457295562ca25b53eb44f25aed81bed40661175f5",
  "ccb197d06c7b64b6e4a365973e62bdd9816efd9df23225e64840ebf42fdaed86",
  "d11d3e3fbe069166c976fdb20ab982c4b77e53428f8218ff904a6cfafba1e80b",
  "d12a17b76ddf45119d923f65a607e9e25f85d01d8f32cc4636556b7c04f6627e",
  "d15bc1107041c2b3fe244956960e632a0f1d34aa28de583c72c230d9a26c776b",
  "dc831193159f96468c6dda627ba3e1e21b2df12f7e0d7bd0aa546d9f1a979609",
  "ddccd4e5bdf38723c41193cca08bce40ecb8e4a2a0965784ae5f1bf6278385d5",
  "e2a5193a4f1437bc6b146128251c14bb02080f78b3b41868afa67c960d24c05e",
  "ebb42cbe2afac9f44208a4b2aad8a98b0ec0c8adbcc56d49a7b59dfa9482cb0b",
  "ee5f1149c1133c0793d02841f9a6d5652e9525a690d7ac06bf1f2b7188e71896",
  "f8be338036c67ed21d1da0f4e789c93c858a16937931b89b4deaa8a05dc5c8b3",
  "fe93be86c307dedc13ded399c6703316c6f3f0617c3fe49abc307b0db8a28261",
]);
const digest = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

it("B-BOOK-84 enumerates exact affected shared recordings, including composite and branch lines", () => {
  expect(preFixAffected.size).toBe(86);
  const correctedKeys = Object.keys(dictionary).filter(key => preFixAffected.has(digest(key)));
  expect(correctedKeys).toHaveLength(86);
  expect(correctedKeys.every(key => dictionary[key].includes("ɡ") && !dictionary[key].includes("g"))).toBe(true);
  const matched = new Set<string>();
  const files: { id: string; folder: string; file: string; cues: boolean; textSha256: string; priorAudioSha256: string }[] = [];
  const unaffected: { id: string; folder: string; file: string; audioSha256: string }[] = [];
  let total = 0;
  for (const id of STOCK_LIBRARY_BOOK_IDS) {
    const book = LIBRARY_BOOKS[id];
    const shipped = sharedNarrationShipped(book);
    for (const folder of VOICE_FOLDERS) {
      if (!folder.startsWith("he")) continue;
      const lines = bookNarrationFiles(book, folder).filter(f => shipped[folder].includes(f.file));
      if (!lines.length) continue;
      const report: Record<string, { text: string; audio: string }> = JSON.parse(
        readFileSync(join(__dirname, "stock-voices", `${id}.${folder}.json`), "utf8"),
      );
      expect(lines.map(f => f.file).sort()).toEqual(Object.keys(report).sort());
      for (const line of lines) {
        const row = report[line.file];
        expect(digest(line.text)).toBe(row.text);
        expect(row.audio, `${id}/${folder}/${line.file} audio SHA-256`).toMatch(/^[a-f0-9]{64}$/);
        total++;
        const hits = phrases(line.text).map(digest).filter(h => preFixAffected.has(h));
        if (!hits.length) {
          unaffected.push({ id, folder, file: line.file, audioSha256: row.audio });
          continue;
        }
        hits.forEach(h => matched.add(h));
        files.push({ id, folder, file: line.file, cues: line.cues, textSha256: row.text, priorAudioSha256: row.audio });
      }
    }
  }
  expect(total).toBeGreaterThan(0);
  expect(files.length).toBeGreaterThan(0);
  // This is the pinned pre-repair corpus, not a moving catalogue target. A
  // changed corpus requires an explicit inventory review before rendering.
  expect(matched.size).toBe(preFixAffected.size);
  expect(total).toBe(140);
  expect(files).toHaveLength(64);
  expect(unaffected).toHaveLength(76);
  const paths = [...files, ...unaffected].map(f => `${f.id}/${f.folder}/${f.file}`);
  expect(new Set(paths).size).toBe(total);
  console.info("B-BOOK-84 repair inventory " + JSON.stringify({
    recordings: total,
    affected: files.length,
    unaffected: total - files.length,
    affectedSentenceKeys: matched.size,
    unreferencedAffectedKeys: preFixAffected.size - matched.size,
    files,
    preserveAudio: unaffected,
  }));
});
