// Test helper for the uploads specs.
// The uploaded_files collection, in memory.
export function fakeFileModel() {
  const rows = new Map<string, { _id: string; data: Buffer }>();
  return {
    rows,
    insertMany: jest.fn(async (docs: { _id: string; data: Buffer }[]) => {
      docs.forEach((d) => rows.set(d._id, d));
    }),
    deleteOne: jest.fn(async ({ _id }: { _id: string }) => {
      rows.delete(_id);
    }),
    findById: jest.fn(async (id: string) => rows.get(id) ?? null),
  };
}
