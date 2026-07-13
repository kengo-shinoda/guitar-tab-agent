interface FileListTransfer {
  readonly files: FileList;
  readonly items: {
    add(file: File): void;
  };
}

type FileListTransferConstructor = new () => FileListTransfer;

export function fileListWithSingleFile(
  file: File,
  FileListTransferConstructor: FileListTransferConstructor | undefined =
    globalThis.DataTransfer
): FileList | null {
  if (FileListTransferConstructor == null) {
    return null;
  }

  const transfer = new FileListTransferConstructor();
  transfer.items.add(file);
  return transfer.files;
}

export function syncFileInputToFile(
  input: HTMLInputElement,
  file: File
): boolean {
  const files = fileListWithSingleFile(file);
  if (files == null) {
    return false;
  }

  input.files = files;
  return true;
}
