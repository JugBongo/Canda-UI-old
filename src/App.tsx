import { createSignal, onMount, onCleanup, createEffect, batch } from "solid-js";
import { getCurrentWindow } from '@tauri-apps/api/window';
import customTheme from "./themes/customTheme.ts" // FINALLY
import * as Monaco from "monaco-editor";
import { Minus, Maximize2, X, AlertTriangle, Unplug, ChevronRight, Delete, Play, Plus, Folder, Save, Bolt } from "lucide-solid";
import "./App.css";
import "./output.css";
import "./input.css";
import "./themes.css"

import { open, save } from '@tauri-apps/plugin-dialog';
import { readTextFile, writeTextFile } from '@tauri-apps/plugin-fs';

const [editorInstance, setEditorInstance] = createSignal<Monaco.editor.IStandaloneCodeEditor | null>(null);

function App() {
  let editorContainer: HTMLDivElement | null = null;
  const [activeTab, setActiveTab] = createSignal(0);
  const [tabs, setTabs] = createSignal<{ content: string, closing: boolean, opening: boolean }[]>([
    { content: "-- Canda on top!!!", closing: false, opening: false },
  ]);

  const [editorContent, setEditorContent] = createSignal("");
  const [nextTabKey, setNextTabKey] = createSignal(1);
  const [statusMessage, setStatusMessage] = createSignal<string | null>(null);
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  const [currentTheme, setCurrentTheme] = createSignal("default");

  const switchTheme = (theme: string) => {
    document.documentElement.classList.remove(
      "theme-ultDark",
      "theme-ultLight",
      "theme-GreenCDA"
    );

    if (theme !== "default") {
      document.documentElement.classList.add(`theme-${theme}`);
    }

    localStorage.setItem("theme", theme);
    setCurrentTheme(theme);
  };


  const showStatusMessage = (message: string) => {
    setStatusMessage(message);
    setTimeout(() => {
      setStatusMessage(null);
    }, 3000);
  };

  const setupTitlebarButtons = async () => {
    const appWindow = getCurrentWindow();
    const buttons = [
      { id: 'titlebar-minimize', action: () => appWindow.minimize() },
      { id: 'titlebar-maximize', action: () => appWindow.toggleMaximize() },
      { id: 'titlebar-close', action: () => appWindow.close() }
    ];

    buttons.forEach(({ id, action }) => {
      const button = document.getElementById(id);
      if (button) button.addEventListener('click', action);
    });
  };

  createEffect(() => {
    const instance = editorInstance();
    const currentTabs = tabs();
    const activeIdx = activeTab();

    if (instance && currentTabs.length > 0 && activeIdx >= 0 && activeIdx < currentTabs.length) {
      instance.setValue(currentTabs[activeIdx].content);
    }
  });

  const closeTab = (index: number) => {
    if (tabs().length === 1) return;
    const currentTabs = tabs();
    setTabs(
      currentTabs.map((tab, i) => (i === index ? { ...tab, closing: true } : tab))
    );

    setTimeout(() => {
      const updatedTabs = currentTabs.filter((_, i) => i !== index);
      setTabs(updatedTabs);

      if (activeTab() === index) {
        if (updatedTabs.length > 0) {
          const newActiveTab = index >= updatedTabs.length ? updatedTabs.length - 1 : index;
          setActiveTab(newActiveTab);

          const newContent = updatedTabs[newActiveTab].content;
          setEditorContent(newContent);
          const instance = editorInstance();
          if (instance) {
            instance.setValue(newContent);
          }
        } else {
          setActiveTab(0);
          setEditorContent("");
          const instance = editorInstance();
          if (instance) {
            instance.setValue("");
          }
        }
      }
    }, 300);
  };

  const addTab = () => {
    const instance = editorInstance();
    if (instance) {
      batch(() => {
        const updatedTabs = tabs().map((tab, i) =>
          i === activeTab() ? { ...tab, content: editorContent() } : tab
        );

        const newTab = { content: `-- Canda on top!!!`, closing: false, opening: true, key: nextTabKey() };
        setTabs([...updatedTabs, newTab]);
        setNextTabKey(nextTabKey() + 1);

        const newActiveTab = updatedTabs.length;
        setActiveTab(newActiveTab);
        setEditorContent(newTab.content);
        instance.setValue(newTab.content);
      });

      setTimeout(() => {
        setTabs(tabs().map(tab => tab.opening ? { ...tab, opening: false } : tab));
      }, 300);
    }
  };

  const openFile = async () => {
    try {
      const filePath = await open({
        filters: [
          { name: 'Lua Files', extensions: ['lua'] },
          { name: 'Text Files', extensions: ['txt'] },
        ],
      });

      if (filePath) {
        const fileContent = await readTextFile(filePath as string);

        const instance = editorInstance();
        if (instance) {
          batch(() => {
            const updatedTabs = tabs().map((tab, i) =>
              i === activeTab() ? { ...tab, content: editorContent() } : tab
            );

            const newTab = { content: fileContent, closing: false, opening: true, key: nextTabKey() };
            setTabs([...updatedTabs, newTab]);
            setNextTabKey(nextTabKey() + 1);

            const newActiveTab = updatedTabs.length;
            setActiveTab(newActiveTab);
            setEditorContent(fileContent);
            instance.setValue(fileContent);
          });

          setTimeout(() => {
            setTabs(tabs().map(tab => tab.opening ? { ...tab, opening: false } : tab));
          }, 300);
        }
      }
    } catch (error) {
      console.error('Error opening file:', error);
    }
  };

  const saveFile = async () => {
    try {
      const instance = editorInstance();
      if (!instance) {
        console.error('Editor instance not found');
        return;
      }

      const content = instance.getValue();

      const filePath = await save({
        filters: [
          { name: 'Lua Files', extensions: ['lua'] },
          { name: 'Text Files', extensions: ['txt'] },
        ],
      });

      if (filePath) {
        await writeTextFile(filePath, content);
        console.log('File saved successfully:', filePath);
      }
    } catch (error) {
      console.error('Error saving file:', error);
    }
  };

  onMount(async () => {
    await setupTitlebarButtons();
    let buttonCleanups: (() => void)[] = [];

    Monaco.editor.defineTheme("customTheme", customTheme);
    Monaco.editor.setTheme("customTheme");

    if (editorContainer) {
      const instance = Monaco.editor.create(editorContainer, {
        value: tabs()[activeTab()].content,
        language: "lua",
        fontFamily: "'0xProto'",
        fontSize: 14,
        automaticLayout: true,
        cursorSmoothCaretAnimation: "on",
      });

      setEditorInstance(instance);

      instance.onDidChangeModelContent(() => {
        setEditorContent(instance.getValue());
      });

      const resizeObserver = new ResizeObserver(() => {
        instance.layout();
      });
      resizeObserver.observe(editorContainer);

      const savedTheme = localStorage.getItem("theme") || "default";
      switchTheme(savedTheme);

      onCleanup(() => {
        buttonCleanups.forEach(cleanup => cleanup());
        buttonCleanups = [];
      });
    }
  });

  const handleTabClick = (index: number) => {
    const instance = editorInstance();
    if (instance) {
      batch(() => {
        setTabs(
          tabs().map((tab, i) =>
            i === activeTab() ? { ...tab, content: editorContent() } : tab
          )
        );

        setActiveTab(index);
        const newContent = tabs()[index].content;
        setEditorContent(newContent);
        instance.setValue(newContent);
      });
    }
  };

  const [activeSettingsTab, setActiveSettingsTab] = createSignal(1);

  return (
    <main class="item-1 flex flex-col w-full h-screen max-h-screen select-none inset-shadow-sm overflow-hidden" id="main">
      <div class="flex flex-col w-full h-screen max-h-screen select-none inset-shadow-sm">
        {settingsOpen() && (
          <div class="fixed inset-0 flex items-center justify-center bg-background1/70 z-50 rounded-[15px] transition-all duration-100">
            <div class="bg-black/40 backdrop-blur-xs p-6 rounded-xl shadow-xl border border-white/20 w-5/6 h-5/6 settings-enter flex flex-col">
              <h2 class="text-lg font-semibold text-white">Settings</h2>

              <div class="flex space-x-1 mt-4 w-full">
                <button
                  class={`tab-btn px-4 py-2 w-full rounded-sm rounded-l-2xl border border-white/30 ${activeSettingsTab() === 1 ? 'bg-zinc-700/50' : 'bg-black/20'
                    } text-white rounded-lg hover:bg-white/20 transition`}
                  onClick={() => setActiveSettingsTab(1)}
                >
                  Main
                </button>
                <button
                  class={`tab-btn px-4 py-2 w-full rounded-sm border border-white/30 ${activeSettingsTab() === 2 ? 'bg-zinc-700/50' : 'bg-black/20'
                    } text-white rounded-lg hover:bg-white/20 transition`}
                  onClick={() => setActiveSettingsTab(2)}
                >
                  Security
                </button>
                <button
                  class={`tab-btn px-4 py-2 w-full rounded-sm border border-white/30 ${activeSettingsTab() === 3 ? 'bg-zinc-700/50' : 'bg-black/20'
                    } text-white rounded-lg hover:bg-white/20 transition`}
                  onClick={() => setActiveSettingsTab(3)}
                >
                  Appearance
                </button>
                <button
                  class={`tab-btn px-4 py-2 w-full rounded-r-2xl rounded-sm border border-white/30 ${activeSettingsTab() === 4 ? 'bg-zinc-700/50' : 'bg-black/20'
                    } text-white rounded-lg hover:bg-white/20 transition`}
                  onClick={() => setActiveSettingsTab(4)}
                >
                  Advanced
                </button>
              </div>

              <div class="flex-grow mt-4 rounded-lg overflow-scroll">
                {activeSettingsTab() === 1 && (
                  <div class="text-white">
                    {/* Main Settings Content */}
                    <div class="flex flex-col space-y-1">
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-t-2xl rounded-b-sm p-2">
                        <p>Auto Execute</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2">
                        <p>HWID Spoofer</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2">
                        <p>Dump all Scripts on Join</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2">
                        <p>Script Manager</p>
                        <label class="Chevr ml-auto mr-3">
                          <ChevronRight size={22} strokeWidth={1.2} />
                        </label>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-b-2xl rounded-t-sm p-2">
                        <p>Error Handler</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}
                {activeSettingsTab() === 2 && (
                  <div class="text-white">
                    {/* Security Settings Content */}
                    <div class="flex flex-col space-y-1">
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-t-2xl rounded-b-sm p-2">
                        <p>Allow File System</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2">
                        <p>Allow HTTP Traffic</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2">
                        <p>Queue on teleport query</p>
                        <label class="switch ml-auto">
                          <input type="checkbox" />
                          <span class="slider"></span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}
                {activeSettingsTab() === 3 && (
                  <div class="text-white">
                    {/* Appearance Settings Content */}
                    <div class="flex flex-col space-y-1">
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-b-sm rounded-t-2xl p-2 text-center cursor-pointer" onClick={() => switchTheme("default")}>
                        <p class="text-center m-auto select-none">Default</p>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2 text-center cursor-pointer" onClick={() => switchTheme("ultDark")}>
                        <p class="text-center m-auto select-none">ultDark</p>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-sm p-2 text-center cursor-pointer" onClick={() => switchTheme("ultLight")}>
                        <p class="text-center m-auto select-none">ultLight</p>
                      </div>
                      <div class="flex flex-row w-full bg-black/40 border border-white/30 rounded-t-sm rounded-b-2xl p-2 text-center cursor-pointer" onClick={() => switchTheme("GreenCDA")}>
                        <p class="text-center m-auto select-none">GreenCDA</p>
                      </div>
                    </div>
                  </div>
                )}
                {activeSettingsTab() === 4 && (
                  <div class="text-white">
                    {/* Advanced Settings Content */}
                    Advanced Settings
                  </div>
                )}
              </div>

              <button
                class="mt-2 px-4 py-2 bg-black/20 text-white rounded-2xl border border-white/30 hover:bg-white/20 transition"
                onClick={() => {
                  const el = document.querySelector('.settings-enter');
                  if (el) {
                    el.classList.replace('settings-enter', 'settings-exit');
                    setTimeout(() => setSettingsOpen(false), 200);
                  }
                }}
              >
                Close
              </button>
            </div>
          </div>
        )}


        {statusMessage() && (
          <div class="fixed bottom-[67px] min-w-fit transform -translate-x-1/2 z-50 status-message-enter cursor-default" style="left: calc(100% - 105px);">
            <div class="bg-black/60 border border-white/30 rounded-[5px] px-4 py-2 shadow-lg">
              <div class="text-white/90 font-montserrat text-sm flex items-center">
                <AlertTriangle class="mr-2" size={16} strokeWidth={2} color="white" />
                {statusMessage()}
              </div>
            </div>
          </div>
        )}


        <div
          class="title-bar rounded-[10px] text-white text-sm font-medium flex items-center justify-center select-none z-30 transition-all"
          style={{ "-webkit-app-region": "drag" }}
          data-tauri-drag-region
        >
          <p class="text-element z-40 cursor-default text-md ml-3 font-montserrat">Canda</p>
          <div class="flex-grow"></div>
          <div class="pr-2 z-40" id="titlebar-minimize">
            <Minus class="pr-2 transform-gpu transition-all hover:stroke-yellow-300 duration-100" size={24} strokeWidth={1.2} color="white" />
          </div>
          <div id="titlebar-maximize">
            <Maximize2 class="pr-2 transform-gpu transition-all hover:stroke-white/60 duration-100" size={24} strokeWidth={1.2} color="white" />
          </div>
          <div id="titlebar-close">
            <X class="pr-2 transform-gpu transition-all hover:stroke-red-500 duration-100" size={28} strokeWidth={1.2} color="white" />
          </div>
        </div>


        <div class="main-content mt-10 mr-[5px] ml-[5px] flex flex-col relative select-none rounded-[15px] bg-white/0">
          <div class="content flex flex-col w-full h-full rounded-[10px] min-h-0">

            <div class="editor-1 relative flex-grow overflow-hidden rounded-[10px] select-none flex flex-col min-h-0">

              <div ref={(el) => (editorContainer = el)} class="flex-grow overflow-hidden rounded-[10px]"></div>
            </div>
          </div>
        </div>


        <div class="full-ass-bar flex flex-row overflow-hidden items-center m-auto mb-[6px] rounded-[10px] bg-black/30">
          <div class="flex max-h-12 justify-center items-center space-x-3 z-10 transition-all duration-300">
            <div class="button-container p-[6px] flex w-40 h-12 items-center space-x-1 transition-all duration-300">
              <div class="button-element w-full h-full rounded-[4px] p-[1px]">
                <button class="w-full h-full flex items-center justify-center rounded-l-[100px] rounded-r-[20px] transition cursor-pointer" onClick={() => showStatusMessage("Roblox not found...")}>
                  <Unplug size={22} strokeWidth={1.2} />
                </button>
              </div>
              <div class="button-element w-full h-full rounded-[4px] p-[1px]">
                <button
                  class="w-full h-full flex items-center justify-center rounded-[4px] transition cursor-pointer"
                  onClick={() => {
                    const instance = editorInstance();
                    if (instance) {
                      instance.setValue("");
                      setEditorContent("");
                    }
                  }}
                >
                  <Delete size={22} strokeWidth={1.2} />
                </button>
              </div>
              <div class="button-element w-full h-full rounded-[4px] p-[1px]">
                <button class="w-full h-full flex items-center justify-center rounded-r-[100px] rounded-l-[20px] transition cursor-pointer">
                  <Play size={22} strokeWidth={1.2} />
                </button>
              </div>
            </div>
          </div>
          <div
            class="bar flex w-full transition-all duration-300"
          >
            <div
              classList={{
                'min-w-40 flex h-12 space-x-1 p-1.5 transition-all duration-300': true,
              }}
            >
              <div class="button-element w-full h-full rounded-[4px] p-[1px]">
                <button class="w-full h-full flex items-center justify-center rounded-l-[100px] rounded-r-[20px] transition cursor-pointer" onClick={openFile}>
                  <Folder size={22} strokeWidth={1.2} />
                </button>
              </div>
              <div class="button-element w-full h-full rounded-[4px] p-[1px]">
                <button class="w-full h-full flex items-center justify-center rounded-r-[3px] rounded-l-[3px] transition cursor-pointer" onClick={saveFile}>
                  <Save size={22} strokeWidth={1.2} />
                </button>
              </div>
              <div class="button-element w-full h-full rounded-[4px] p-[1px]">
                <button class="w-full h-full flex items-center justify-center rounded-r-[100px] rounded-l-[20px] transition cursor-pointer" onClick={() => setSettingsOpen(true)}>
                  <Bolt size={22} strokeWidth={1.2} />
                </button>
              </div>
            </div>



            <div class="googoo-bar w-full overflow-x-auto scrollbar-hide h-12 p-1.5" style="margin-right: 50px;">
              <div class="fuck flex-nowrap inline-flex whitespace-nowrap h-full scrollbar-hide w-full max-h-12 space-x-4 gap-[4px] z-10">
                {tabs().map((tab, index) => (
                  <div
                    class={`tab relative cursor-pointer w-full min-w-[100px] text-center rounded-[5px] ${activeTab() === index ? 'border-white/90' : ''} ${tab.closing ? 'tab-closing' : ''} ${tab.opening ? 'tab-opening' : ''}`}
                    onClick={() => handleTabClick(index)}
                  >
                    <div class={`w-full h-full rounded-[4px] button-element p-[1px] ${activeTab() === index ? '' : ''}`}>
                      <button class={`w-full h-full flex items-center justify-center transition cursor-pointer ${index === 0 ? 'rounded-l-[100px] rounded-r-[20px]' : 'rounded-[4px]'}`}>
                        <text class="text-white">Tab {index + 1}</text>
                      </button>
                    </div>
                    <div
                      class="close-tab absolute top-0 right-0 mt-2 mr-2 ml-1 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(index);
                      }}
                    >
                      <X size={20} strokeWidth={1.2} />
                    </div>
                  </div>
                ))}
              </div>
              <div
                class="add-tab absolute bottom-0 right-0 h-[36px] mr-[13px] mb-[13px] cursor-pointer flex-grow-0 text-center active:scale-95 transition-all duration-200 rounded-[4px]"
                onClick={addTab}
              >
                <div class="button-element w-10 h-full rounded-[4px] backdrop-blur-xs p-[1px]">
                  <button class="w-full h-full flex items-center justify-center rounded-r-[100px] rounded-l-[20px] transition cursor-pointer">
                    <Plus size={20} strokeWidth={1.2} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default App;
