import { z } from 'zod';

/** Tools the developer answers (the loop pauses). */
export const INTERACTIVE_TOOLS = ['ask_questions', 'propose_spec', 'propose_files'] as const;
/** Tools the server answers by itself (the loop carries on). */
export const SERVER_TOOLS = ['read_project_file', 'list_project_files', 'get_library_docs', 'get_template'] as const;

export const AskQuestionsInput = z.object({
  intro: z.string().optional(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        question: z.string(),
        options: z.array(z.string()).optional(),
        multiple: z.boolean().optional(),
        default: z.string().optional(),
        helpText: z.string().optional(),
      }),
    )
    .min(1)
    .max(8),
});

export const ProposeSpecInput = z.object({
  title: z.string(),
  markdown: z.string(),
});

export const ProposeFilesInput = z.object({
  summary: z.string(),
  files: z
    .array(z.object({ path: z.string(), content: z.string(), note: z.string().optional() }))
    .min(1)
    .max(40),
  assumptions: z.array(z.string()).optional(),
  nextSteps: z.array(z.string()).optional(),
  /** The address (route) that shows the page being created or changed, for example "/customers". Lets the developer preview it. */
  previewRoute: z
    .string()
    .regex(/^\/[\w\-/:.]{0,119}$/)
    .optional(),
});

export const ReadProjectFileInput = z.object({ path: z.string() });
export const ListProjectFilesInput = z.object({ dir: z.string().optional() });
export const GetLibraryDocsInput = z.object({ names: z.array(z.string()).min(1).max(12) });
export const GetTemplateInput = z.object({ name: z.string() });

const schema = (s: z.ZodType) => {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(s) as Record<string, unknown>;
  return rest as { type: 'object'; [k: string]: unknown };
};

/** Tool definitions sent to Claude. File contents stream as they are written, so the UI can show progress. */
export function toolDefinitions() {
  return [
    {
      name: 'ask_questions',
      description:
        'Ask the developer questions in the wizard, as a form. Use the question IDs from the playbooks. Group at most 6 questions per round, give a default for each, and give options when the answer is a choice. Call this alone and write nothing after it. The answers come back as the result.',
      input_schema: schema(AskQuestionsInput),
    },
    {
      name: 'propose_spec',
      description:
        'Show the one-page spec (use the spec template) and wait for the developer to approve it or ask for changes. Call this alone and write nothing after it. Do not build before it is approved.',
      input_schema: schema(ProposeSpecInput),
    },
    {
      name: 'propose_files',
      description:
        'Propose the files to create or change, as complete file contents, with project-relative paths using forward slashes. The developer reviews a diff for each file and approves some, all or none. Include tests and anything copied from templates. When the files add or change a page, set previewRoute to the address that shows it (the route you added to the routes file, for example "/customers"; use ":id" style parameters only if the page cannot be opened without one, and then leave it out). Call this alone and write nothing after it.',
      eager_input_streaming: true,
      input_schema: schema(ProposeFilesInput),
    },
    {
      name: 'read_project_file',
      description: 'Read one file of the developer\'s project (project-relative path). Secrets are masked and files that can hold secrets are refused.',
      input_schema: schema(ReadProjectFileInput),
    },
    {
      name: 'list_project_files',
      description: 'List files under a folder of the project (default "src"). Use it to find a similar existing page.',
      input_schema: schema(ListProjectFilesInput),
    },
    {
      name: 'get_library_docs',
      description:
        `Get the reference page of components of the project's UI libraries, by selector or name (for example "ck-input", "ck-multi-select-2", "mat-button"), or a guide ("guide" for a taught library's guide; "services", "conventions", "selection-guide", "coverage" for CoreKit). Call it for every component before you use it, and pass several names in one call.`,
      input_schema: schema(GetLibraryDocsInput),
    },
    {
      name: 'get_template',
      description: 'Get a template file to copy into the project: "page-layout.scss" or "unsaved-changes.guard.ts".',
      input_schema: schema(GetTemplateInput),
    },
  ];
}
