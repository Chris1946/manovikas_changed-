import { Packer } from 'docx';
import fs from 'fs';
import { buildAssessmentDoc } from './reportDoc';

export async function generateAssessmentDocx(data: any, outPath: string) {
  const doc = buildAssessmentDoc(data);
  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(outPath, buffer);
}
