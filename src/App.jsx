import React, { useState, useEffect, useRef } from 'react';
import { Upload, FileText, Code, RefreshCw, Copy, Check, Image as ImageIcon, ArrowRight, Loader2, AlertCircle, Settings, Key, Zap, Download, Send, Sparkles, ZoomIn, ZoomOut, Maximize, Undo, Redo } from 'lucide-react';

export default function App() {
  const [image, setImage] = useState(null);
  const [mimeType, setMimeType] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Main Data State
  const [output, setOutput] = useState(null);
  
  // History State for Undo/Redo
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('preview');
  const [copied, setCopied] = useState(false);
  
  // Zoom States
  const [previewZoom, setPreviewZoom] = useState(0.65);
  const [sourceZoom, setSourceZoom] = useState(1.0);

  // Refinement State
  const [refineInput, setRefineInput] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  
  const [userApiKey, setUserApiKey] = useState('');
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);

  // Refs
  const previewContainerRef = useRef(null);

  useEffect(() => {
    const savedKey = localStorage.getItem('gemini_api_key');
    if (savedKey) setUserApiKey(savedKey);
  }, []);

  // Load html2pdf
  useEffect(() => {
    if (!window.html2pdf) {
      const script = document.createElement('script');
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
      script.async = true;
      document.body.appendChild(script);
      return () => {
        if(document.body.contains(script)) document.body.removeChild(script);
      }
    }
  }, []);

  const handleSaveKey = (key) => {
    setUserApiKey(key);
    localStorage.setItem('gemini_api_key', key);
    setShowApiKeyInput(false);
    setError(null);
  };

  // Helper to update state and history
  const updateOutput = (newOutput) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newOutput);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    setOutput(newOutput);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setOutput(history[newIndex]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setOutput(history[newIndex]);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setOutput(null);
    setHistory([]);
    setHistoryIndex(-1);
    setError(null);
    setMimeType(file.type);
    setSourceZoom(1.0); 

    const reader = new FileReader();
    reader.onloadend = () => {
      setImage(reader.result.split(',')[1]);
      setPreviewUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const processImage = async () => {
    if (!image) return;
    if (!userApiKey) {
      setShowApiKeyInput(true);
      setError("Please enter your API Key to continue.");
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      const prompt = `
        You are a Professional LaTeX Typesetter & Resume Expert.
        Your goal is to create a PIXEL-PERFECT, UNCLUTTERED replica of the attached document.

        ### 1. LAYOUT & SPACING (CRITICAL):
        - **De-Clutter:** Use comfortable spacing. Add 'mb-4' between major sections. Use 'leading-relaxed' for body text.
        - **Two-Page Logic:** If the resume has many sections (e.g., Education, Experience, Projects, Skills), DO NOT squeeze it into one page. Split it logically.
        - **Dates:** In HTML, use '<div class="flex justify-between w-full">' to push dates to the far right.

        ### 2. FORMATTING:
        - **Headers:** Uppercase, Bold, with a bottom border ('border-b-2 border-gray-800 mb-3 pb-1').
        - **Lists:** Use standard bullets with left padding ('list-disc pl-5 space-y-1').
        
        ### 3. OUTPUT STRUCTURE (JSON):
        Return a valid JSON object. 
        - 'pages': An array of HTML strings. Each string is ONE A4 page.
        - If the content is long, put the second half in the second string of the array.
        
        {
          "latex": "Full compilable latex code...",
          "pages": [
            "<div class='p-12 h-full text-sm'>Page 1 HTML content...</div>",
            "<div class='p-12 h-full text-sm'>Page 2 HTML content... (if content spills over)</div>"
          ]
        }
      `;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${userApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              role: "user",
              parts: [
                { text: prompt },
                { inlineData: { mimeType: mimeType || "image/jpeg", data: image } }
              ]
            }],
            generationConfig: { responseMimeType: "application/json" }
          }),
        }
      );

      if (!response.ok) throw new Error(`API Error: ${response.status}`);

      const data = await response.json();
      
      if (data.candidates && data.candidates[0].content) {
        let resultText = data.candidates[0].content.parts[0].text;
        resultText = resultText.replace(/^```json/, '').replace(/^```/, '').replace(/```$/, '').trim();
        const resultJson = JSON.parse(resultText);
        
        if (!resultJson.pages && resultJson.html) {
          resultJson.pages = [resultJson.html];
        }
        
        updateOutput(resultJson); // Use helper to save to history
        setActiveTab('preview');
      } else {
        throw new Error("No content generated.");
      }

    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to process image.");
      if (err.message.includes("400") || err.message.includes("API Key")) {
        setShowApiKeyInput(true);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRefine = async () => {
    if (!refineInput || !output) return;
    setIsRefining(true);
    
    try {
      const prompt = `
        You are an expert Document Editor Agent.
        
        **Current Status:**
        The user is viewing a Resume/Document.
        
        **User Instruction:**
        "${refineInput}"
        
        **Task:**
        1. **Update LaTeX:** Modify the LaTeX code to reflect the user's request (e.g., "make bold", "fix date alignment").
        2. **Update HTML Preview:** regenerate the 'pages' array.
        
        **CRITICAL RULE FOR HTML:**
        - The 'pages' array MUST contain **HTML strings** (<div>, <span>, etc.) using Tailwind CSS.
        - **NEVER** put raw LaTeX code (like \\textbf, \\begin) inside the 'pages' HTML array. This breaks the preview.
        - If the user asks to fix the layout, verify you are returning valid HTML in 'pages'.

        **Output JSON:** { 
          "latex": "Updated LaTeX code...", 
          "pages": ["<div class='p-12'>Page 1 HTML...</div>", "<div class='p-12'>Page 2 HTML...</div>"] 
        }
      `;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${userApiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" }
          }),
        }
      );

      if (!response.ok) throw new Error(`API Error: ${response.status}`);

      const data = await response.json();
      if (data.candidates && data.candidates[0].content) {
        let resultText = data.candidates[0].content.parts[0].text;
        resultText = resultText.replace(/^```json/, '').replace(/^```/, '').replace(/```$/, '').trim();
        const resultJson = JSON.parse(resultText);
        
        if (!resultJson.pages && resultJson.html) resultJson.pages = [resultJson.html];
        
        updateOutput(resultJson); // Save new state to history
        setRefineInput('');
      }
    } catch (err) {
      console.error(err);
      alert("Refinement failed. Please try rephrasing.");
    } finally {
      setIsRefining(false);
    }
  };

  const copyToClipboard = () => {
    if (!output?.latex) return;
    const textArea = document.createElement("textarea");
    textArea.value = output.latex;
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand("copy");
    document.body.removeChild(textArea);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadPdf = () => {
    if (!window.html2pdf || !previewContainerRef.current) return;
    const element = previewContainerRef.current.cloneNode(true);
    
    // Force A4 width context for the clone
    const tempContainer = document.createElement('div');
    tempContainer.style.width = '210mm';
    tempContainer.style.position = 'absolute';
    tempContainer.style.left = '-9999px';
    tempContainer.style.top = '0';
    tempContainer.appendChild(element);
    document.body.appendChild(tempContainer);

    // Reset styles for PDF generation
    element.style.transform = 'none';
    element.style.zoom = '1';
    element.className = ''; // Clear flex/gap classes
    
    const nodes = element.querySelectorAll('.page-sheet');
    nodes.forEach(node => {
      node.style.margin = '0';
      node.style.boxShadow = 'none';
      node.style.pageBreakAfter = 'always'; // Force page break
      node.style.height = '297mm'; // Enforce A4 height
      node.style.overflow = 'hidden'; // Prevent overflow
    });
    if (nodes.length > 0) nodes[nodes.length - 1].style.pageBreakAfter = 'auto';

    const opt = {
      margin: 0,
      filename: 'document.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, letterRendering: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    window.html2pdf().set(opt).from(element).save().then(() => {
        document.body.removeChild(tempContainer);
    });
  };

  return (
    <>
      <style>
        {`
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
          @import url('https://fonts.googleapis.com/css2?family=Merriweather:wght@300;400;700&display=swap');
          body { font-family: 'Inter', sans-serif; }
          .font-serif { font-family: 'Merriweather', serif; }
          
          /* Custom Scrollbar */
          ::-webkit-scrollbar { width: 10px; height: 10px; }
          ::-webkit-scrollbar-track { background: #f1f5f9; }
          ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 5px; border: 2px solid #f1f5f9; }
          ::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        `}
      </style>
      
      <div className="min-h-screen bg-slate-50 text-slate-900">
        {/* API Key Modal */}
        {showApiKeyInput && (
          <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8 border border-slate-100">
              <div className="flex items-center gap-3 mb-6 text-indigo-600">
                <Key size={24} />
                <h3 className="text-xl font-bold text-slate-900">Configure API</h3>
              </div>
              <input type="password" placeholder="Paste Gemini Key..." className="w-full p-3 border rounded-xl mb-6" value={userApiKey} onChange={(e) => setUserApiKey(e.target.value)} />
              <div className="flex gap-3">
                <button onClick={() => setShowApiKeyInput(false)} className="flex-1 py-2.5 text-slate-500 hover:bg-slate-100 rounded-xl">Cancel</button>
                <button onClick={() => handleSaveKey(userApiKey)} className="flex-1 py-2.5 bg-indigo-600 text-white rounded-xl">Save</button>
              </div>
            </div>
          </div>
        )}

        {/* Header */}
        <header className="bg-white/80 backdrop-blur-md border-b border-slate-200/60 sticky top-0 z-30 h-16">
          <div className="max-w-full px-6 h-full flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-gradient-to-br from-indigo-600 to-violet-600 text-white p-1.5 rounded-lg shadow-lg">
                <Zap size={18} className="fill-current" />
              </div>
              <span className="font-bold text-xl tracking-tight text-slate-900">Snap<span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-violet-600">2Text</span></span>
            </div>
            <button onClick={() => setShowApiKeyInput(true)} className="flex items-center gap-2 text-xs font-medium px-3 py-1.5 rounded-full border text-slate-600 bg-white hover:bg-slate-50">
              {userApiKey ? <Check size={12} className="text-green-500"/> : <Settings size={12} />} {userApiKey ? 'Connected' : 'Set Key'}
            </button>
          </div>
        </header>

        <main className="h-[calc(100vh-4rem)] flex overflow-hidden">
          
          {/* LEFT PANEL: Source Image */}
          <div className="w-1/2 flex flex-col border-r border-slate-200 bg-slate-50/50">
            <div className="p-2 border-b border-slate-200 bg-white flex justify-between items-center shrink-0 shadow-sm z-10">
              <h2 className="font-semibold text-slate-700 flex items-center gap-2 text-sm ml-2">
                <ImageIcon size={16} className="text-indigo-600" /> Source
              </h2>
              {previewUrl && (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                    <button onClick={() => setSourceZoom(z => Math.max(0.2, z - 0.1))} className="p-1.5 hover:bg-white rounded-md text-slate-600"><ZoomOut size={14}/></button>
                    <span className="text-[10px] font-mono w-8 text-center">{Math.round(sourceZoom * 100)}%</span>
                    <button onClick={() => setSourceZoom(z => Math.min(3.0, z + 0.1))} className="p-1.5 hover:bg-white rounded-md text-slate-600"><ZoomIn size={14}/></button>
                    <div className="w-px h-3 bg-slate-300 mx-1"></div>
                    <button onClick={() => setSourceZoom(1.0)} className="p-1.5 hover:bg-white rounded-md text-slate-600" title="Reset"><Maximize size={14}/></button>
                  </div>
                  <button onClick={() => { setImage(null); setPreviewUrl(null); setOutput(null); }} className="text-xs text-red-500 hover:bg-red-50 px-3 py-1.5 rounded font-medium transition-colors">Clear</button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-auto p-8 relative flex justify-center bg-slate-100">
              {!previewUrl ? (
                <div className="self-center border-2 border-dashed border-slate-300 rounded-2xl p-10 text-center hover:border-indigo-400 hover:bg-indigo-50/50 transition-all cursor-pointer relative group">
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                  <Upload size={32} className="mx-auto text-slate-400 group-hover:text-indigo-500 mb-4 transition-colors" />
                  <p className="text-slate-600 font-medium">Click or Paste Image</p>
                  <p className="text-xs text-slate-400 mt-1">JPG, PNG, WEBP</p>
                </div>
              ) : (
                <div 
                  style={{ transform: `scale(${sourceZoom})`, transformOrigin: 'top center', transition: 'transform 0.1s ease-out' }}
                  className="origin-top"
                >
                  <img src={previewUrl} alt="Source" className="max-w-[90%] shadow-xl rounded-lg mx-auto" />
                  <div className="fixed bottom-6 left-1/4 -translate-x-1/2 z-10">
                     <button onClick={processImage} disabled={isProcessing} className="shadow-2xl bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-full font-semibold flex items-center gap-2 transition-transform active:scale-95 disabled:opacity-80">
                       {isProcessing ? <Loader2 size={18} className="animate-spin"/> : <ArrowRight size={18} />}
                       {isProcessing ? 'Analyzing...' : 'Convert to LaTeX'}
                     </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANEL: Output & Preview */}
          <div className="w-1/2 flex flex-col bg-white">
            <div className="flex border-b border-slate-200 shrink-0">
              <button onClick={() => setActiveTab('preview')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 ${activeTab === 'preview' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:bg-slate-50'}`}>
                <RefreshCw size={16} /> Web Preview
              </button>
              <button onClick={() => setActiveTab('code')} className={`flex-1 py-3 text-sm font-medium flex items-center justify-center gap-2 border-b-2 ${activeTab === 'code' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:bg-slate-50'}`}>
                <Code size={16} /> LaTeX Code
              </button>
            </div>

            <div className="flex-1 relative overflow-hidden flex flex-col">
              {!output ? (
                <div className="flex-1 flex items-center justify-center text-slate-300 flex-col">
                  <FileText size={48} strokeWidth={1} />
                  <p className="mt-4">Ready to Generate</p>
                </div>
              ) : (
                <>
                  {activeTab === 'code' && (
                    <div className="flex-1 flex flex-col bg-slate-900 overflow-hidden">
                      <div className="flex justify-between items-center p-2 bg-slate-800 border-b border-slate-700 shrink-0">
                        <span className="text-xs text-slate-400 font-mono pl-2">main.tex</span>
                        <button onClick={copyToClipboard} className="text-xs bg-indigo-600 text-white px-3 py-1 rounded flex items-center gap-1">{copied ? <Check size={12}/> : <Copy size={12}/>} Copy</button>
                      </div>
                      <textarea readOnly value={output.latex} className="flex-1 bg-slate-900 text-slate-300 p-4 font-mono text-sm outline-none resize-none" />
                    </div>
                  )}

                  {activeTab === 'preview' && (
                    <div className="flex-1 flex flex-col relative bg-slate-100 overflow-hidden">
                      {/* Preview Toolbar */}
                      <div className="p-2 bg-white border-b border-slate-200 flex justify-between items-center shadow-sm z-10 shrink-0">
                        <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg">
                          <button onClick={() => setPreviewZoom(z => Math.max(0.2, z - 0.1))} className="p-1.5 hover:bg-white rounded-md text-slate-600"><ZoomOut size={14}/></button>
                          <span className="text-[10px] font-mono w-8 text-center">{Math.round(previewZoom * 100)}%</span>
                          <button onClick={() => setPreviewZoom(z => Math.min(2.0, z + 0.1))} className="p-1.5 hover:bg-white rounded-md text-slate-600"><ZoomIn size={14}/></button>
                          <div className="w-px h-3 bg-slate-300 mx-1"></div>
                          <button onClick={() => setPreviewZoom(0.65)} className="p-1.5 hover:bg-white rounded-md text-slate-600" title="Fit"><Maximize size={14}/></button>
                        </div>
                        <button onClick={handleDownloadPdf} className="flex items-center gap-1.5 text-xs font-bold bg-indigo-600 text-white px-3 py-1.5 rounded-md hover:bg-indigo-700 transition-colors shadow-sm">
                          <Download size={14} /> PDF
                        </button>
                      </div>

                      {/* Multi-Page Canvas - NOW WITH CORRECT SCROLLBAR */}
                      <div className="flex-1 overflow-auto p-8 bg-slate-200/50 flex flex-col items-center">
                        <div 
                          ref={previewContainerRef}
                          style={{ 
                            // Use CSS Zoom for non-firefox browsers for better scrollbar handling
                            zoom: previewZoom 
                          }}
                          className="flex flex-col gap-8 origin-top"
                        >
                          {output.pages?.map((pageHtml, idx) => (
                            <div 
                              key={idx}
                              className="page-sheet w-[210mm] min-h-[297mm] bg-white shadow-2xl text-slate-900 p-[15mm] relative mx-auto text-sm leading-normal" 
                              dangerouslySetInnerHTML={{ __html: pageHtml }} 
                            />
                          ))}
                        </div>
                        <div className="h-20 shrink-0 w-full"></div> 
                      </div>

                      {/* Chat Agent with Undo/Redo */}
                      <div className="bg-white border-t border-slate-200 p-3 shrink-0 z-20 flex flex-col gap-2">
                        <div className="flex items-center justify-between px-1">
                           <span className="text-xs font-medium text-slate-400">AI Refinement Agent</span>
                           <div className="flex items-center gap-1">
                             <button onClick={handleUndo} disabled={historyIndex <= 0} className="p-1 hover:bg-slate-100 rounded text-slate-500 disabled:opacity-30" title="Undo"><Undo size={14}/></button>
                             <button onClick={handleRedo} disabled={historyIndex >= history.length - 1} className="p-1 hover:bg-slate-100 rounded text-slate-500 disabled:opacity-30" title="Redo"><Redo size={14}/></button>
                           </div>
                        </div>
                        <div className="relative flex items-center">
                          <div className="absolute left-3 text-indigo-500">{isRefining ? <Loader2 size={16} className="animate-spin"/> : <Sparkles size={16}/>}</div>
                          <input 
                            type="text" 
                            value={refineInput}
                            onChange={e => setRefineInput(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && handleRefine()}
                            disabled={isRefining}
                            placeholder="Type to edit (e.g., 'Fix the date alignment', 'Make headers blue')..." 
                            className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-10 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                          />
                          <button onClick={handleRefine} disabled={!refineInput || isRefining} className="absolute right-2 p-1.5 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-50"><Send size={14}/></button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </main>
      </div>
    </>
  );
}