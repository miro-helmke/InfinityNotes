export const aiModelOptions = [
  {
    label: 'Gemini 3.1 Flash Lite Preview',
    value: 'gemini-3.1-flash-lite-preview',
  },
  {
    label: 'Gemini 2.5 Flash Lite',
    value: 'gemini-2.5-flash-lite',
  },
  {
    label: 'Gemini 2.5 Flash',
    value: 'gemini-2.5-flash',
  },
] as const;

export const resolveAiModelOptions = (currentModel: string) => {
  const trimmedCurrentModel = currentModel.trim();
  if (!trimmedCurrentModel) {
    return [...aiModelOptions];
  }

  const hasCurrentModel = aiModelOptions.some((option) => option.value === trimmedCurrentModel);
  if (hasCurrentModel) {
    return [...aiModelOptions];
  }

  return [
    {
      label: `${trimmedCurrentModel} (Saved)`,
      value: trimmedCurrentModel,
    },
    ...aiModelOptions,
  ];
};
