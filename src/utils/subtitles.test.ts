import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCaptionAfter,
  findActiveCaption,
  formatTimeASS,
  formatTimeDisplay,
  formatTimeSRT,
  formatTimeVTT,
  generateASS,
  generateSRT,
  generateVTT,
  hexToASSColor,
  mergeWithNextCaption,
  normalizeWhisperChunks,
  parseTimeInput,
  rechunkCaptions,
  splitCaptionSegment,
  splitTextIntoCueLines,
} from './subtitles';
import {
  buildFfmpegArgs,
  detectSilence,
  mergePcmChunks,
  pcmF32BytesToFloat32,
  resampleMonoLinear,
  sanitizeInputExtension,
} from './audio';
import { DEFAULT_TEMPLATE } from './templates';
import { CaptionSegment } from '../types';

const sampleCaptions: CaptionSegment[] = [
  { id: 'c1', start: 0.5, end: 3.5, text: 'First line of dialogue here' },
  { id: 'c2', start: 4.0, end: 7.25, text: 'Second line continues the story' },
];

test('timecode formatters output standard SRT, VTT, ASS, and display strings', () => {
  assert.equal(formatTimeSRT(3661.234), '01:01:01,234');
  assert.equal(formatTimeVTT(3661.234), '01:01:01.234');
  assert.equal(formatTimeASS(3661.234), '1:01:01.23');
  assert.equal(formatTimeDisplay(65.4), '01:05.4');
  assert.equal(formatTimeDisplay(8.2), '00:08.2');
});

test('parseTimeInput handles seconds, MM:SS, HH:MM:SS, and rejects invalid values', () => {
  assert.equal(parseTimeInput('12.5'), 12.5);
  assert.equal(parseTimeInput('01:05.2'), 65.2);
  assert.equal(parseTimeInput('01:02:03,500'), 3723.5);
  assert.equal(parseTimeInput('bad'), null);
  assert.equal(parseTimeInput('01:75'), null);
});

test('findActiveCaption returns matching segment within inclusive bounds', () => {
  assert.equal(findActiveCaption(sampleCaptions, 0.2), null);
  assert.equal(findActiveCaption(sampleCaptions, 0.5)?.id, 'c1');
  assert.equal(findActiveCaption(sampleCaptions, 5.1)?.id, 'c2');
  assert.equal(findActiveCaption(sampleCaptions, 3.8), null);
});

test('splitCaptionSegment splits duration and words cleanly', () => {
  const result = splitCaptionSegment(sampleCaptions, 'c1');
  assert.equal(result.length, 3);
  assert.equal(result[0].start, 0.5);
  assert.equal(result[0].end, 2.0);
  assert.equal(result[1].start, 2.0);
  assert.equal(result[1].end, 3.5);
  assert.equal(result[0].text, 'First line of');
  assert.equal(result[1].text, 'dialogue here');
});

test('mergeWithNextCaption combines text and spans start to end', () => {
  const result = mergeWithNextCaption(sampleCaptions, 'c1');
  assert.equal(result.length, 1);
  assert.equal(result[0].start, 0.5);
  assert.equal(result[0].end, 7.25);
  assert.equal(result[0].text, 'First line of dialogue here Second line continues the story');
});

test('addCaptionAfter inserts chronologically within duration', () => {
  const result = addCaptionAfter(sampleCaptions, 3.6, 10);
  assert.equal(result.length, 3);
  assert.equal(result[1].start, 3.6);
  assert.equal(result[1].end, 6.6);
});

test('hexToASSColor converts RRGGBB + opacity into &HAABBGGRR', () => {
  assert.equal(hexToASSColor('#FF0000', 1), '&H000000FF');
  assert.equal(hexToASSColor('#00FF00', 0), '&HFF00FF00');
  assert.equal(hexToASSColor('#FFE135', 1), '&H0035E1FF');
});

test('generateSRT, generateVTT, and generateASS produce valid formatted output', () => {
  const srt = generateSRT(sampleCaptions);
  assert.ok(srt.includes('00:00:00,500 --> 00:00:03,500'));
  assert.ok(srt.includes('First line of dialogue here'));

  const vtt = generateVTT(sampleCaptions, 'uppercase');
  assert.ok(vtt.startsWith('WEBVTT\n\n'));
  assert.ok(vtt.includes('00:00:00.500 --> 00:00:03.500'));
  assert.ok(vtt.includes('FIRST LINE OF DIALOGUE HERE'));

  const ass = generateASS(sampleCaptions, {
    ...DEFAULT_TEMPLATE.style,
    fontFamily: 'Montserrat',
    bgOpacity: 0.75,
    bgColor: '#0A0D12',
  });
  assert.ok(ass.includes('[Script Info]'));
  assert.ok(ass.includes('Style: Default,Montserrat,'));
  assert.ok(ass.includes(',3,')); // BorderStyle 3 for opaque background box
  assert.ok(ass.includes('Dialogue: 0,0:00:00.50,0:00:03.50,Default'));
});

test('normalizeWhisperChunks splits long paragraphs and handles null timestamps', () => {
  const longResult = {
    chunks: [
      {
        text: 'Welcome to this quick guide. Today we are testing automatic video subtitle generation inside the browser without typing a single word manually.',
        timestamp: [0, null] as [number, number | null],
      },
    ],
  };
  const cues = normalizeWhisperChunks(longResult, 12, 10);
  assert.ok(cues.length >= 2);
  assert.equal(cues[0].start, 0);
  assert.equal(cues[cues.length - 1].end, 12);
  assert.ok(cues.every((c) => c.end > c.start && c.text.length > 0));

  const fallback = normalizeWhisperChunks(
    { text: 'Short clip with no chunk array provided.' },
    6,
    12
  );
  assert.equal(fallback.length, 1);
  assert.equal(fallback[0].start, 0);
  assert.equal(fallback[0].end, 6);
});

test('mergePcmChunks, resampleMonoLinear, and detectSilence behave accurately', () => {
  const a = new Float32Array([0, 0.5, 1.0]);
  const b = new Float32Array([0.5, 0]);
  const merged = mergePcmChunks([a, b]);
  assert.equal(merged.length, 5);
  assert.equal(merged[2], 1.0);

  const downsampled = resampleMonoLinear(new Float32Array(48000).fill(0.25), 48000, 16000);
  assert.equal(downsampled.length, 16000);
  assert.ok(Math.abs(downsampled[0] - 0.25) < 0.001);

  assert.equal(detectSilence(new Float32Array(1000).fill(0)), true);
  assert.equal(detectSilence(merged), false);
});

test('FFmpeg fallback helpers sanitize extensions, build corrupt-tolerant args, and safely convert PCM bytes', () => {
  assert.equal(sanitizeInputExtension('clip.MOV'), 'mov');
  assert.equal(sanitizeInputExtension('weird name.mp4?v=1'), 'mp4v1');
  assert.equal(sanitizeInputExtension('noext'), 'mp4');
  assert.equal(sanitizeInputExtension('file.waytoolongextension'), 'mp4');

  const args = buildFfmpegArgs('input.mov', 'output.pcm');
  assert.ok(args.includes('ignore_err'));
  assert.ok(args.includes('+genpts+discardcorrupt'));
  assert.ok(args.includes('pcm_f32le'));
  assert.ok(args.includes('16000'));
  assert.equal(args[args.length - 1], 'output.pcm');

  const source = new Float32Array([0.25, -0.5, 0.75]);
  // Wrap with 1 leading offset byte and 2 trailing garbage bytes to verify alignment safety
  const padded = new Uint8Array(1 + source.byteLength + 2);
  padded.set(new Uint8Array(source.buffer), 1);
  const unalignedSlice = padded.subarray(1, 1 + source.byteLength + 2);
  const converted = pcmF32BytesToFloat32(unalignedSlice);
  assert.equal(converted.length, 3);
  assert.ok(Math.abs(converted[0] - 0.25) < 1e-6);
  assert.ok(Math.abs(converted[1] + 0.5) < 1e-6);
  assert.ok(Math.abs(converted[2] - 0.75) < 1e-6);
  assert.equal(pcmF32BytesToFloat32(new Uint8Array([1, 2])).length, 0);
});

test('splitTextIntoCueLines and rechunkCaptions keep cues at max 5 balanced words aligned to audio span', () => {
  const balanced = splitTextIntoCueLines('one two three four five six', 5);
  assert.deepEqual(balanced, ['one two three', 'four five six']);

  const long = splitTextIntoCueLines(
    'Today we are going to build vertical captions that fit cleanly inside every nine by sixteen video frame.',
    5
  );
  assert.ok(long.length >= 4);
  for (const cue of long) {
    assert.ok(cue.split(/\s+/).length <= 5, `Cue exceeded 5 words: "${cue}"`);
  }

  const rechunked = rechunkCaptions(
    [{ id: 'long-1', start: 2.0, end: 8.0, text: 'This is a much longer sentence that should split into short vertical captions' }],
    5
  );
  assert.ok(rechunked.length >= 3);
  assert.equal(rechunked[0].start, 2.0);
  assert.equal(rechunked[rechunked.length - 1].end, 8.0);
  for (let i = 0; i < rechunked.length; i++) {
    assert.ok(rechunked[i].text.split(/\s+/).length <= 5);
    assert.ok(rechunked[i].end > rechunked[i].start);
    if (i > 0) assert.equal(rechunked[i].start, rechunked[i - 1].end);
  }
});
