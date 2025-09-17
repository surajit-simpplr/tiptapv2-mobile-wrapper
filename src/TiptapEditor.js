import React, { useRef, useState, useEffect, useMemo } from "react";
import { Theme, Editor as TiptapEditorV2 } from "@simpplr/tiptap-editor";
import { UIProvider } from "@simpplr/athena-ui";
import { tiptapUtilities } from "./tiptapUtilities";

const TiptapEditorComponent = () => {
  const [value, setValue] = useState("");
  const editorRef = useRef(null);
  const params = new URLSearchParams(window.location.search);
  const [isDarkTheme, setDarkTheme] = useState(
    params.get("isDarkMode") === "true"
  );

  const [isAutoFocus, setAutoFocus] = useState(
    params.get("focus") === "true" ?? false
  );
  const [placeholderFromUrl, setPlaceholder] = useState(
    params.get("placeholder")
  );
  const [maxHeight, setMaxHeight] = useState(() => {
    const raw = params.get("maxHeight");
    if (raw?.toLowerCase() === "auto") return "auto";
    const parsed = parseInt(raw);
    return !isNaN(parsed) ? parsed : 100; // default
  });
  const [showTopToolbar, setShowTopToolbar] = useState(
    params.get("showTopToolbar") === "true" ?? false
  );

  const changeMaxHeight = (height) => {
    setMaxHeight(height);
    // Scroll after height is updated
    setTimeout(() => {
      const contentDiv = document.querySelector('.tiptap-content-selector');
      if (contentDiv) {
        contentDiv.scrollTop = contentDiv.scrollHeight;
      }
    }, 0);
  }

  const onChangeToDarkTheme = (isDark) => {
    document.body.style.background = isDark ? 'black' : 'white';
    setDarkTheme(isDark);
  };

  const onChangeToolbar = (show) => {
    setShowTopToolbar(show);
  };

  const onEditContent = (value) => {
    setTimeout(() => {
      const editor = editorRef.current?.editor;
      if (!editor) return;

      editor.commands.setContent(value); // JSON set
      editor.chain().focus(editor.state.doc.content.size).run(); // Cursor to end

    }, 0);
  };




  const onClearContent = (value) => {
    setValue("");
  
    const editor = editorRef?.current?.editor;
    if (!editor) return;
  
    editor.chain().clearContent().run();
  
    if (value === true || value === "true") {
      // Use double-step focus instead of blur → focus (prevents keyboard flicker)
      setTimeout(() => {
        editor.chain().setTextSelection(0).focus("start", { scrollIntoView: false }).run();
  
        // Extra nudge for Android: trigger update again
        requestAnimationFrame(() => {
          if (editor.isEmpty) {
            editor.commands.focus("start", { scrollIntoView: false });
          }
        });
      }, 30);
    }
  };
  
  
  const onBlurEditor = () => {
    editorRef?.current?.editor?.chain()?.blur().run();
  };

  const setEditorFocus = (shouldFocus) => {
    const editor = editorRef?.current?.editor;
    if (!editor) return;
    if (shouldFocus) {
      editor.commands.focus()
    } else {
      editor.commands.blur();
    }
  };

  const updatePlaceholder = (value) => {
    setPlaceholder(value);
  };

  const insertLink = (key, value) => {
    editorRef?.current?.editor
      ?.chain()
      .focus()
      .insertContent({
        type: "text",
        text: key,
        marks: [
          {
            type: "link",
            attrs: {
              href: value,
              target: "_blank",
              rel: "noopener noreferrer nofollow",
              class: null,
            },
          },
        ],
      })
      .unsetMark("link")
      .run();
  };

  const sendEditorContent = () => {
    const editorInstance = editorRef.current?.editor;

    if (editorInstance) {
      const html = editorInstance.getHTML() ?? "";
      const json = editorInstance.getJSON() ?? "";
      const text = editorInstance.getText() ?? "";
      let count = 0;
      const traverse = (node) => {
        if (!node || typeof node !== "object") return;
        if (node.type === "UserAndSiteMention") {
          count++;
        }
        if (Array.isArray(node.content)) {
          node.content.forEach(traverse);
        }
      };
      traverse(json);
      const payload = {
        html,
        json,
        count,
        text
      };

      console.log("payload", payload);

      // Send to iOS
      if (window.webkit?.messageHandlers?.callbackHandler) {
        window.webkit.messageHandlers.callbackHandler.postMessage({
          html,
          json,
          count,
          text
        });
        setValue("");
      }

      // Send to Android
      if (window.Android?.onEditorData) {
        window.Android.onEditorData(payload.html, JSON.stringify(payload.json), count);
        setValue("");
      }
      if(window.Android?.onEditorDataNew){
        window.Android.onEditorDataNew(payload.html, JSON.stringify(payload.json), payload.text, count);
        setValue("");
      }
    }
  };

  const handleChange = (newValue) => {
    setValue(newValue);
    const editorInstance = editorRef?.current?.editor;

    if (!editorInstance) return;

    try {
      const value = editorInstance.getText?.() ?? "";
      const html = editorInstance.getHTML?.() ?? "";

      // iOS
      try {
        window.webkit?.messageHandlers?.onChange?.postMessage(value);
      } catch (e) {
        console.error("iOS onChange error:", e);
      }

      // Android
      if (
        window.Android?.onChange &&
        typeof value === "string" &&
        typeof html === "string"
      ) {
        try {
          window.Android.onChange(value, html);
        } catch (e) {
          console.error("Android onChange error:", e);
        }
      }
    } catch (e) {
      console.error("handleChange error:", e);
    }
  };


  function insertMentionIntoEditor(userData) {
    const editor = editorRef.current?.editor;
    if (!editor) return;

    const label = userData.name ?? "";
    const id = userData?.id;
    const type = userData?.type;
    const isInitial = userData?.isInitial === "true";


    const textBefore = editor.state.doc.textBetween(
      0,
      editor.state.selection.from,
      "\n",
      "\n"
    );

    // ✅ Updated regex to allow just @ or #
    const mentionMatch = textBefore.match(/@[\w .-]* ?$/);
    const topicMatch = textBefore.match(/#[\w .-]* ?$/);

    if (mentionMatch || topicMatch || isInitial) {
      if (isInitial) {
        onClearContent(true)
        editor
          .chain()
          .focus()
          .insertContent({
            type: "UserAndSiteMention",
            attrs: {
              id: id,
              label: label,
              type: type,
            },
          })
          .insertContent({ type: "text", text: " " }) // optional space after mention
          .focus('end')
          .run();
          setTimeout(() => {
            const endPos = editor.state.doc.content.size;
            editor.commands.setTextSelection(endPos);
            editor.commands.focus(endPos, { scrollIntoView: false });
          }, 50)
      } else {
        const length = (mentionMatch || topicMatch)[0].length;
        const from = editor.state.selection.from - length;
        const to = editor.state.selection.from;

        const group = type === "topic" ? "TopicMention" : "UserAndSiteMention";

        editor
          .chain()
          .focus()
          .deleteRange({ from, to }) // Remove @ or # if needed
          .insertContent({
            type: group,
            attrs: {
              id: id,
              label: label,
              type: type,
            },
          })
          .insertContent({ type: "text", text: " " }) // optional space after mention
          .run();
      }
    }
  }



window.resolveMentionResults = (data) => {
  const parsedData = typeof data === "string" ? JSON.parse(data) : data;
  if (parsedData && (parsedData.name || parsedData.handle) && parsedData.id) {
    insertMentionIntoEditor(parsedData);
  }
};

const getUsersAndSites = async ({ query }) => {
  const value = query.trim();

  if (value === "" || value?.length < 0) {
    return [];
  }

  // Clear previous results
  window.mentionResults = [];

  // Ask Android
  if (window.Android?.onMentionQuery) {
    window.Android.onMentionQuery(value);
  }
  if (window.webkit?.messageHandlers?.onMentionQuery) {
    window.webkit.messageHandlers.onMentionQuery.postMessage(value);
  }
  return [];
};

const getTopics = async ({ query }) => {
  const value = query.trim();

  if (value === "" || value?.length < 0) {
    return [];
  }

  // Clear previous results
  window.topicsResults = [];

  // Ask Android
  if (window.Android?.onMentionQuery) {
    window.Android.onTopicsQuery(value);
  }
  if (window.webkit?.messageHandlers?.onMentionQuery) {
    window.webkit.messageHandlers.onTopicsQuery.postMessage(value);
  }
  return [];
};

function moveCursorToEnd() {
  const editor = editorRef?.current?.editor;
  if (!editor) return;

  // ✅ This moves caret to the very end of document
  editor.commands.focus('end', { scrollIntoView: true });
}


// Expose global function for Android to manually fetch editor content
useEffect(() => {
  window.getEditorContent = sendEditorContent;
  window.moveCursorToEnd = moveCursorToEnd;
  window.setDarkMode = (isDark) => {
    onChangeToDarkTheme(isDark === "true" || isDark === true);
  };
  window.editContent = (value) => {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    onEditContent(parsed);
  };
  window.setHtmlText = (value) => {
    onEditContent(value);
  };
  window.onUpdatePlaceholder = (value) => {
    updatePlaceholder(value);
  };
  window.clearEditorContent = (value = false) => {
    onClearContent(value);
  };
  window.onBlurEditor = () => {
    onBlurEditor();
  };
  window.onInsertLink = (key, value) => {
    insertLink(key, value);
  };
  window.toggleTopToolbar = (shouldShow) => {
    onChangeToolbar(shouldShow === true || shouldShow === "true");
  };
  window.setAutoFocus = (autoFocus) => {
    setAutoFocus(autoFocus === true || autoFocus === "true");
  };
  window.setMaxHeight = (value) => {
    if (typeof value === "string" && value.toLowerCase() === "auto") {
      changeMaxHeight("auto");
      return;
    }
    const parsed = parseInt(value);
    if (!isNaN(parsed)) {
      changeMaxHeight(parsed);
    } else {
      console.warn("Invalid maxHeight value:", value);
    }

  };

  window.setEditorFocus = (value) => {
    const shouldFocus = value === true || value === "true";
    setEditorFocus(shouldFocus);
  };


  return () => {
    delete window.getEditorContent;
    delete window.setDarkMode;
    delete window.editContent;
    delete window.clearEditorContent;
    delete window.onBlurEditor;
    delete window.onUpdatePlaceholder;
    delete window.onInsertLink;
    delete window.toggleTopToolbar;
    delete window.setMaxHeight
    delete window.setEditorFocus
    delete window.setAutoFocus
    delete window.moveCursorToEnd;
  };
}, []);

useEffect(() => {
  const editor = editorRef.current?.editor;
  if (!editor) return;

  let prevMentionIds = [];
  let prevTopicIds = [];

  const getMentionIds = (doc) => {
    const ids = [];
    try {
      doc?.descendants?.((node) => {
        if (node.type.name === "UserAndSiteMention" && node.attrs?.id) {
          ids.push(node.attrs.id);
        }
        return true;
      });
    } catch (e) {
      console.error("Error while extracting mentions", e);
    }
    return ids;
  };

  const getTopicIds = (doc) => {
    const ids = [];
    try {
      doc?.descendants?.((node) => {
        if (node.type.name === "TopicMention" && node.attrs?.id) {
          ids.push(node.attrs.id);
        }
        return true;
      });
    } catch (e) {
      console.error("Error while extracting topics", e);
    }
    return ids;
  };

  const handleTransaction = ({ transaction }) => {
    const newMentionIds = getMentionIds(editor.state.doc);
    const newTopicIds = getTopicIds(editor.state.doc);

    // Detect removed mentions
    const removedMentions = prevMentionIds.filter(
      (id) => !newMentionIds.includes(id)
    );

    if (removedMentions.length > 0) {
      try {
        if (window.webkit?.messageHandlers?.onMentionRemoved) {
          window.webkit.messageHandlers.onMentionRemoved.postMessage({
            removedMentions,
          });
        } else {
          console.log("iOS onMentionRemoved failed");
        }
      } catch (e) {
        console.error("iOS onMentionRemoved failed", e);
      }

      try {
        window.Android?.onMentionRemoved?.(JSON.stringify(removedMentions));
      } catch (e) {
        console.error("Android onMentionRemoved failed", e);
      }
    }

    // Detect removed topics
    const removedTopics = prevTopicIds.filter(
      (id) => !newTopicIds.includes(id)
    );

    if (removedTopics.length > 0) {
      try {
        if (window.webkit?.messageHandlers?.onTopicRemoved) {
          window.webkit.messageHandlers.onTopicRemoved.postMessage({
            removedTopics,
          });
        } else {
          console.log("iOS onTopicRemoved failed");
        }
      } catch (e) {
        console.error("iOS onTopicRemoved failed", e);
      }

      try {
        window.Android?.onTopicRemoved?.(JSON.stringify(removedTopics));
      } catch (e) {
        console.error("Android onTopicRemoved failed", e);
      }
    }

    // Update previous states
    prevMentionIds = newMentionIds;
    prevTopicIds = newTopicIds;
  };

  // Set initial mentions
  prevMentionIds = getMentionIds(editor.state.doc);
  prevTopicIds = getTopicIds(editor.state.doc);

  editor.on("transaction", handleTransaction);

  return () => {
    editor.off("transaction", handleTransaction);
  };
}, []);


useEffect(() => {
  const editor = editorRef.current?.editor;
  if (!editor) return;

  let lastMentionPos = -1;
  let lastTopicPos = -1;

  const handleSelectionUpdate = () => {
    const state = editor.state;
    const { from } = state.selection;
    const textBefore = state.doc.textBetween(0, from, "\n", "\n");

    // Check for mention start
    const mentionPos = textBefore.lastIndexOf("@");
    if (mentionPos !== -1 && mentionPos !== lastMentionPos) {
      lastMentionPos = mentionPos;
      if (window.webkit?.messageHandlers?.onMentionStarted) {
        window.webkit.messageHandlers.onMentionStarted.postMessage(null);
      } else {
        console.log("iOS onMentionStarted failed")
      }
      window.Android?.onMentionStarted();
    }

    // Check for topic start
    const topicPos = textBefore.lastIndexOf("#");
    if (topicPos !== -1 && topicPos !== lastTopicPos) {
      lastTopicPos = topicPos;
      if (window.webkit?.messageHandlers?.onTopicStarted) {
        window.webkit.messageHandlers.onTopicStarted.postMessage(null);
      } else {
        console.log("iOS onTopicStarted failed")
      }
      window.Android?.onTopicStarted();
    }
  };

  const handleTransaction = ({ transaction }) => {
    const state = editor.state;
    const { from } = state.selection;
    const textBefore = state.doc.textBetween(0, from, "\n", "\n");

    // MENTION Cancel
    if (lastMentionPos !== -1) {
      const hasMentionNode = state.doc.textContent.includes("UserAndSiteMention");
      if (!textBefore.includes("@") && !hasMentionNode) {
        lastMentionPos = -1;
        if (window.webkit?.messageHandlers?.onMentionCancelled) {
          window.webkit.messageHandlers.onMentionCancelled.postMessage(null);
        } else {
          console.log("iOS onMentionCancelled failed")
        }
        window.Android?.onMentionCancelled();
      }
    }

    // TOPIC Cancel
    if (lastTopicPos !== -1) {
      let hasTopicNode = false;
      state.doc.descendants((node) => {
        if (node.type.name === "TopicMention") {
          hasTopicNode = true;
          return false;
        }
        return true;
      });

      if (!textBefore.includes("#") && !hasTopicNode) {
        lastTopicPos = -1;
        if (window.webkit?.messageHandlers?.onTopicCancelled) {
          window.webkit.messageHandlers.onTopicCancelled.postMessage(null);
        } else {
          console.log("iOS onTopicCancelled failed")
        }
        window.Android?.onTopicCancelled();
      }
    }

    // Reset after MENTION insert
    const mentionInserted = transaction.steps.some(step =>
      JSON.stringify(step.toJSON()).includes("UserAndSiteMention")
    );
    if (mentionInserted) lastMentionPos = -1;

    // Reset after TOPIC insert
    const topicInserted = transaction.steps.some(step =>
      JSON.stringify(step.toJSON()).includes("TopicMention")
    );
    if (topicInserted) lastTopicPos = -1;
  };

  editor.on("selectionUpdate", handleSelectionUpdate);
  editor.on("transaction", handleTransaction);

  return () => {
    editor.off("selectionUpdate", handleSelectionUpdate);
    editor.off("transaction", handleTransaction);
  };
}, []);


// runs once – no `isDarkTheme` in deps
useEffect(() => {
  let sent = false;

  async function fire() {
    if (sent) return;
    sent = true;

    /* === bridge to native === */
    try { window.webkit?.messageHandlers?.onPageReady?.postMessage({}); }
    catch (e) { console.warn('iOS bridge failed', e); }

    try { window.Android?.onPageReady?.(); }
    catch (e) { console.warn('Android bridge failed', e); }
  }

  // wait for DOM + fonts
  async function whenFullyRendered() {
    await document.fonts?.ready;                 // web‑fonts
    requestAnimationFrame(() => {                // paint #1
      requestAnimationFrame(fire);               // paint #2 ⇒ pixels visible
    });
  }

  /** Fallback timer in case the page never fires `load`
      (e.g. intercepted schemes, local html, etc.)               */
  const safety = setInterval(() => {
    if (editorRef.current?.editor) {
      whenFullyRendered();
      clearInterval(safety);
    }
  }, 200);

  if (document.readyState === 'complete') {
    whenFullyRendered();
  } else {
    window.addEventListener('load', whenFullyRendered, { once: true });
  }

  return () => {
    clearInterval(safety);
    window.removeEventListener('load', whenFullyRendered);
  };
}, []);

useEffect(() => {
  const editor = editorRef.current?.editor;
  if (!editor) return;

  const hasFocus = { current: false };

  const notifyFocusChange = (isFocused) => {
    console.log(`Editor is now ${isFocused ? "focused" : "blurred"}`);

    // iOS
    if (window.webkit?.messageHandlers?.onEditorFocusChange) {
      window.webkit.messageHandlers.onEditorFocusChange.postMessage(isFocused);
    }

    // Android
    window.Android?.onEditorFocusChange?.(isFocused);
  };

  const handleFocus = () => {
    if (!hasFocus.current) {
      hasFocus.current = true;
      notifyFocusChange(true);
    }
  };

  const handleBlur = () => {
    if (hasFocus.current) {
      hasFocus.current = false;
      notifyFocusChange(false);
    }
  };

  editor.on("focus", handleFocus);
  editor.on("blur", handleBlur);

  return () => {
    editor.off("focus", handleFocus);
    editor.off("blur", handleBlur);
  };
}, []);

useEffect(() => {
  const style = document.createElement("style");
  document.body.style.background = isDarkTheme ? 'black' : 'white';
  if (isDarkTheme) {
    style.textContent = `
        ::selection {
          background: rgba(0, 120, 215, 0.3);
          color: white;
        }
      `;
  } else {
    style.textContent = `
        ::selection {
          background: rgba(0, 120, 215, 0.3);
          color: black;
        }
      `;
  }

  document.head.appendChild(style);

  return () => {
    document.head.removeChild(style);
  };
}, [isDarkTheme]);


// useEffect(() => {
//   const editor = editorRef.current?.editor;
//   if (!editor) return;

//   const updateFormattingStates = () => {
//     setIsBoldActive(editor.isActive("bold"));
//   };

//   editor.on("selectionUpdate", updateFormattingStates);
//   editor.on("transaction", updateFormattingStates);

//   return () => {
//     editor.off("selectionUpdate", updateFormattingStates);
//     editor.off("transaction", updateFormattingStates);
//   };
// }, [editorRef]);

const editor = useMemo(
  () => (
    <TiptapEditorV2
      key={placeholderFromUrl}
      editorRef={editorRef}
      isMessagingView={true}
      theme={isDarkTheme ? Theme.Dark : Theme.Light}
      placeholder={placeholderFromUrl}
      value={value}
      onChange={handleChange}
      hasBorder={false}
      autoFocus={isAutoFocus ? true : false}
      contentStyles={{
        overflowY: maxHeight === "auto" ? "visible" : "scroll",
        maxHeight: maxHeight === "auto" ? "none" : `${maxHeight}px`,
        minHeight: "auto",
        textAlign: "start",
        marginRight: 0,
        borderRadius: 0,
        border: 0
      }}
      wrapperStyles={{
        borderRadius: 0,
        border: 0,
        padding: "0px !important"
      }}

      linkOptions={{
        anchorlink: true,
        autolink: true,
      }}
      maxCharacters={2000}
      enableHardBreak={false}
      utilities={{ ...tiptapUtilities, getUsersAndSites, getTopics }}
      features={["emphasis", "mentions", "lists", "topics","emoji"]}
      pinToolbar ={showTopToolbar}
      controls={{
        toggleTopbarButton: { defaultValue: showTopToolbar },
      }}
    />
  ),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [placeholderFromUrl, value, isDarkTheme, showTopToolbar, maxHeight, isAutoFocus]
);

return (
  <div style={{ position: "relative", zIndex: 0 }}>
    <UIProvider>{editor}</UIProvider>
  </div>
);
};

export default TiptapEditorComponent;
