import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Italic, Link2, List, ListOrdered, Quote, Redo2, Undo2 } from "lucide-react";
import { useState } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select";

type Props = { label: string; content: string; onChange: (html: string) => void };

export default function RichTextContent({ label, content, onChange }: Props) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } })],
    content,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "rich-text min-h-48 max-h-[60svh] overflow-y-auto px-3 py-3 outline-none",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": label,
      },
    },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });
  if (!editor) return null;
  return (
    <div className="border-input bg-card focus-within:border-ring focus-within:ring-ring/50 rounded-md border focus-within:ring-[3px]">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const [link, setLink] = useState<string | null>(null);
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      block: editor.isActive("heading", { level: 2 }) ? "2" : editor.isActive("heading", { level: 3 }) ? "3" : "p",
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      link: editor.isActive("link"),
      bullet: editor.isActive("bulletList"),
      ordered: editor.isActive("orderedList"),
      quote: editor.isActive("blockquote"),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  const tool = (name: string, Icon: typeof Bold, run: () => void, active?: boolean, disabled?: boolean) => (
    <Button
      type="button"
      size="icon-sm"
      variant={active ? "secondary" : "ghost"}
      aria-label={name}
      title={name}
      aria-pressed={active}
      disabled={disabled}
      // Keeps the text selection and the phone keyboard while a tool is pressed.
      onMouseDown={(event) => event.preventDefault()}
      onClick={run}
    >
      <Icon aria-hidden />
    </Button>
  );

  const applyLink = () => {
    const url = (link ?? "").trim();
    if (!url) chain().extendMarkRange("link").unsetLink().run();
    else {
      const href = /^(https?:|mailto:|tel:|\/|#)/.test(url) ? url : `https://${url}`;
      if (editor.state.selection.empty && !editor.isActive("link")) {
        chain()
          .insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href } }] })
          .run();
      } else chain().extendMarkRange("link").setLink({ href }).run();
    }
    setLink(null);
  };

  return (
    <div className="border-b p-1">
      <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Text formatting">
        <NativeSelect
          size="sm"
          aria-label="Text style"
          value={state.block}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "p") chain().setParagraph().run();
            else
              chain()
                .setHeading({ level: value === "2" ? 2 : 3 })
                .run();
          }}
        >
          <NativeSelectOption value="p">Paragraph</NativeSelectOption>
          <NativeSelectOption value="2">Heading</NativeSelectOption>
          <NativeSelectOption value="3">Subheading</NativeSelectOption>
        </NativeSelect>
        {tool("Bold", Bold, () => chain().toggleBold().run(), state.bold)}
        {tool("Italic", Italic, () => chain().toggleItalic().run(), state.italic)}
        {tool("Link", Link2, () => setLink(editor.getAttributes("link").href ?? ""), state.link)}
        {tool("Bullet list", List, () => chain().toggleBulletList().run(), state.bullet)}
        {tool("Numbered list", ListOrdered, () => chain().toggleOrderedList().run(), state.ordered)}
        {tool("Quote", Quote, () => chain().toggleBlockquote().run(), state.quote)}
        {tool("Undo", Undo2, () => chain().undo().run(), undefined, !state.undo)}
        {tool("Redo", Redo2, () => chain().redo().run(), undefined, !state.redo)}
      </div>
      {link !== null && (
        <div className="flex gap-2 p-1">
          <Input
            aria-label="Link address"
            placeholder="https://"
            inputMode="url"
            autoFocus
            value={link}
            onChange={(event) => setLink(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") setLink(null);
              if (event.key !== "Enter") return;
              event.preventDefault();
              applyLink();
            }}
          />
          <Button type="button" onClick={applyLink}>
            {link ? "Add link" : "Remove link"}
          </Button>
        </div>
      )}
    </div>
  );
}
