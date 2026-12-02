import { useCallback, useEffect, useRef } from 'react';

const identityNormalize = (val) => (val == null ? '' : String(val));

/**
 * Provides a stable `handleEditorUpdate` callback (safe to pass into `useEditor`
 * before `editor` is initialized, free of TDZ and stale-closure issues).
 */
export const useTipTapUpdateHandler = (onChange, normalize = identityNormalize) => {
  const onChangeRef = useRef(onChange);
  const normalizeRef = useRef(normalize);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    normalizeRef.current = normalize;
  }, [normalize]);

  const lastEmittedHtmlRef = useRef(undefined);

  const handleEditorUpdate = useCallback(({ editor: ed }) => {
    const html = ed.getHTML();
    const cleanHtml = ed.isEmpty ? '' : html;
    lastEmittedHtmlRef.current = cleanHtml;
    onChangeRef.current?.(cleanHtml);
  }, []);

  const markCleared = useCallback(() => {
    lastEmittedHtmlRef.current = '';
    onChangeRef.current?.('');
  }, []);

  return {
    handleEditorUpdate,
    markCleared,
    lastEmittedHtmlRef,
    normalizeRef,
  };
};

/**
 * Synchronizes external `value` and `disabled` props into TipTap v3 without
 * emitting spurious `onUpdate` events (`{ emitUpdate: false }` and `setEditable(..., false)`).
 */
export const useTipTapPropSync = ({
  editor,
  value,
  disabled = false,
  lastEmittedHtmlRef,
  normalizeRef,
}) => {
  useEffect(() => {
    if (!editor || value === undefined) return;
    if (editor.view?.composing) return;
    if (lastEmittedHtmlRef?.current !== undefined && value === lastEmittedHtmlRef.current) {
      return;
    }

    const currentHtml = editor.getHTML();
    const normalizeFn = normalizeRef?.current || identityNormalize;
    const normalized = normalizeFn(value);
    if (normalized !== currentHtml && (normalized !== '' || !editor.isEmpty)) {
      if (lastEmittedHtmlRef) lastEmittedHtmlRef.current = undefined;
      editor.commands.setContent(normalized, { emitUpdate: false });
    }
  }, [value, editor, lastEmittedHtmlRef, normalizeRef]);

  useEffect(() => {
    if (!editor) return;
    const nextEditable = !disabled;
    if (editor.options.editable !== nextEditable) {
      editor.setEditable(nextEditable, false);
    }
  }, [disabled, editor]);
};
