export const BASIC_PITCH_SAMPLE_RATE = 22050;

export async function decodeAudioFileToMono22050(
  file: File | Blob
): Promise<AudioBuffer> {
  if (file.size === 0) {
    throw new Error("Audio file is empty");
  }

  const audioContext = new AudioContext();
  let decoded: AudioBuffer;
  try {
    const data = await file.arrayBuffer();
    decoded = await audioContext.decodeAudioData(data);
  } catch (error) {
    throw new Error("Audio data could not be decoded", { cause: error });
  } finally {
    await audioContext.close();
  }

  if (decoded.length === 0 || decoded.duration <= 0) {
    throw new Error("Audio data could not be decoded");
  }

  return resampleToMono22050(decoded);
}

async function resampleToMono22050(audioBuffer: AudioBuffer): Promise<AudioBuffer> {
  const targetLength = Math.max(
    1,
    Math.ceil(audioBuffer.duration * BASIC_PITCH_SAMPLE_RATE)
  );
  const offlineContext = new OfflineAudioContext(
    1,
    targetLength,
    BASIC_PITCH_SAMPLE_RATE
  );
  const source = offlineContext.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(offlineContext.destination);
  source.start(0);
  return offlineContext.startRendering();
}
