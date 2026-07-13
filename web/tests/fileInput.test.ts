import { describe, expect, it } from "vitest";

import { fileListWithSingleFile } from "../src/components/fileInput";

class FakeDataTransfer {
  readonly files: FileList;

  readonly items = {
    add: (file: File): void => {
      this.selectedFiles = [file];
    }
  };

  private selectedFiles: File[] = [];

  constructor() {
    const source = this;
    this.files = {
      get length() {
        return source.selectedFiles.length;
      },
      item(index: number) {
        return source.selectedFiles[index] ?? null;
      }
    } as FileList;

    Object.defineProperty(this.files, "0", {
      configurable: true,
      get() {
        return source.selectedFiles[0];
      }
    });
  }
}

describe("fileListWithSingleFile", () => {
  it("creates a FileList containing exactly the provided file", () => {
    const file = new File(["audio"], "recording.webm", { type: "audio/webm" });

    const fileList = fileListWithSingleFile(file, FakeDataTransfer);

    expect(fileList).not.toBeNull();
    expect(fileList?.length).toBe(1);
    expect(fileList?.[0]).toBe(file);
    expect(fileList?.item(0)).toBe(file);
    expect(fileList?.item(1)).toBeNull();
  });

  it("reports unavailable native sync when DataTransfer is missing", () => {
    const file = new File(["audio"], "recording.webm", { type: "audio/webm" });

    expect(fileListWithSingleFile(file, undefined)).toBeNull();
  });
});
