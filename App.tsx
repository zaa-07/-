import React, { useState, useCallback, useEffect, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';

// --- TYPE DECLARATIONS ---

// FIX: Corrected the global window.aistudio type definition to use a named interface `AIStudio`
// to resolve conflicts with other potential declarations.
interface AIStudio {
  hasSelectedApiKey: () => Promise<boolean>;
  openSelectKey: () => Promise<void>;
}

declare global {
  interface Window {
    aistudio: AIStudio;
  }
}

type AspectRatio = '16:9' | '9:16';

interface Prompt {
    id: string;
    title: string;
    description: string;
    prompt: string;
}

// --- CONSTANTS ---

const BASE_PROMPT = "Generate a short, high-quality, cinematic video clip in a photorealistic style, featuring Koby, a mischievous cream-white Scottish Fold cat in a clean, modern living room. The tone is lighthearted and slapstick.";

const PROMPTS: Prompt[] = [
    {
        id: 'box-inspector',
        title: 'The Box Inspector',
        description: 'Koby encounters a mysterious cardboard box and investigates it with great suspicion.',
        prompt: "Koby enters the room and spots a medium-sized cardboard box. He walks around it slowly, sniffing it with intense curiosity. Close-up on his face as his folded ears twitch.",
    },
    {
        id: 'sunbeam-sneeze',
        title: 'The Sunbeam Sneeze',
        description: 'A peaceful nap in a sunbeam is hilariously interrupted by a tiny dust bunny.',
        prompt: "Koby finds a warm sunbeam on the floor and curls up for a nap. A small, fluffy dust bunny drifts by and tickles his nose. Koby sneezes violently, startling himself and rolling comically out of the sunbeam.",
    },
    {
        id: 'box-conqueror',
        title: 'The Box Conqueror',
        description: "Koby's triumphant conquest of the box is short-lived as boredom quickly sets in.",
        prompt: "Koby finally manages to climb onto the top of the cardboard box, standing triumphantly with a proud, conquering expression. After a brief moment, his expression immediately changes to one of boredom and disappointment. He casually jumps down from the box and walks away, leaving the box abandoned in the middle of the room. The final shot is a wide view of the empty box with Koby's paw prints on it."
    }
];

const LOADING_MESSAGES = [
  "Waking up the director...",
  "Casting Koby the cat...",
  "Setting up the scene in the living room...",
  "Rolling the cameras...",
  "This cinematic masterpiece can take a few minutes...",
  "Adding the final touches...",
];

// --- HELPER FUNCTIONS ---

const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
};

// --- SVG ICON COMPONENTS ---

const UploadIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
    </svg>
);

const KeyIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z" />
    </svg>
);

// --- UI HELPER COMPONENTS ---

interface ApiKeySelectorComponentProps {
    onSelectKey: () => void;
}
const ApiKeySelectorComponent: React.FC<ApiKeySelectorComponentProps> = ({ onSelectKey }) => (
    <div className="flex flex-col items-center justify-center text-center p-8 bg-gray-800 border border-yellow-500/30 rounded-lg shadow-lg">
        <KeyIcon className="w-12 h-12 text-yellow-400 mb-4" />
        <h2 className="text-2xl font-bold text-white mb-2">API Key Required</h2>
        <p className="text-gray-400 mb-6 max-w-md">To generate videos with Veo, you need to select an API key. This is a mandatory step before using the app.</p>
        <button
            onClick={onSelectKey}
            className="bg-yellow-500 text-gray-900 font-bold py-2 px-6 rounded-lg hover:bg-yellow-400 transition-colors duration-300 flex items-center space-x-2"
        >
            <KeyIcon className="w-5 h-5" />
            <span>Select API Key</span>
        </button>
        <p className="text-xs text-gray-500 mt-4">
            For more information, see the <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="underline hover:text-yellow-400">billing documentation</a>.
        </p>
    </div>
);

interface ImageUploaderComponentProps {
    imageBase64: string | null;
    onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}
const ImageUploaderComponent: React.FC<ImageUploaderComponentProps> = ({ imageBase64, onFileChange }) => (
    <div className="w-full">
        <label className="text-base font-medium text-white">Starting Image</label>
        <label htmlFor="file-upload" className="cursor-pointer">
            <div className="mt-2 flex justify-center rounded-lg border border-dashed border-gray-600 px-6 py-10 hover:border-indigo-400 transition-colors duration-300 bg-gray-800/50">
                {imageBase64 ? (
                    <img src={imageBase64} alt="Uploaded preview" className="max-h-60 rounded-lg object-contain" />
                ) : (
                    <div className="text-center">
                        <UploadIcon className="mx-auto h-12 w-12 text-gray-500" />
                        <div className="mt-4 flex text-sm leading-6 text-gray-400">
                            <p className="pl-1">Upload an image of Koby</p>
                        </div>
                        <p className="text-xs leading-5 text-gray-500">PNG, JPG, GIF up to 10MB</p>
                    </div>
                )}
            </div>
            <input id="file-upload" name="file-upload" type="file" className="sr-only" onChange={onFileChange} accept="image/*" />
        </label>
    </div>
);

const LoadingComponent: React.FC<{ message: string }> = ({ message }) => (
    <div className="flex flex-col items-center justify-center p-8 bg-gray-800 rounded-lg shadow-lg border border-indigo-500/30">
        <div className="animate-spin rounded-full h-16 w-16 border-t-2 border-b-2 border-indigo-500 mb-4"></div>
        <p className="text-lg font-semibold text-white">{message}</p>
        <p className="text-sm text-gray-400 mt-1">Please be patient, video generation can take a few minutes.</p>
    </div>
);

const VideoResultComponent: React.FC<{ videoUrl: string }> = ({ videoUrl }) => (
    <div className="w-full">
        <h3 className="text-xl font-semibold text-white mb-4 text-center">Your Cinematic Masterpiece!</h3>
        <video controls autoPlay loop src={videoUrl} className="w-full rounded-lg shadow-2xl border border-gray-700">
            Your browser does not support the video tag.
        </video>
    </div>
);

// --- MAIN APP COMPONENT ---

export default function App() {
    const [apiKeySelected, setApiKeySelected] = useState<boolean | null>(null);
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imageBase64, setImageBase64] = useState<string | null>(null);
    const [selectedPromptId, setSelectedPromptId] = useState<string>(PROMPTS[0].id);
    const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState(LOADING_MESSAGES[0]);
    const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    
    const loadingIntervalRef = useRef<number | null>(null);

    useEffect(() => {
        const checkApiKey = async () => {
            if (window.aistudio) {
                const hasKey = await window.aistudio.hasSelectedApiKey();
                setApiKeySelected(hasKey);
            } else {
                setApiKeySelected(true); 
            }
        };
        checkApiKey();
    }, []);

    useEffect(() => {
        if (isLoading) {
            loadingIntervalRef.current = window.setInterval(() => {
                setLoadingMessage(prev => {
                    const currentIndex = LOADING_MESSAGES.indexOf(prev);
                    const nextIndex = (currentIndex + 1) % LOADING_MESSAGES.length;
                    return LOADING_MESSAGES[nextIndex];
                });
            }, 3000);
        } else {
            if (loadingIntervalRef.current) {
                clearInterval(loadingIntervalRef.current);
                loadingIntervalRef.current = null;
            }
        }
        return () => {
            if (loadingIntervalRef.current) {
                clearInterval(loadingIntervalRef.current);
            }
        };
    }, [isLoading]);

    const handleSelectKey = async () => {
        try {
            await window.aistudio.openSelectKey();
            setApiKeySelected(true);
            setError(null);
        } catch (e) {
            console.error("Error opening API key selection:", e);
            setError("Could not open API key selection dialog.");
        }
    };

    const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (file) {
            try {
                setImageFile(file);
                const base64 = await fileToBase64(file);
                setImageBase64(base64);
                setGeneratedVideoUrl(null);
                setError(null);
            } catch (err) {
                console.error("Error converting file to base64", err);
                setError("Failed to read the image file.");
            }
        }
    };
    
    const handleGenerateVideo = useCallback(async () => {
        if (!imageBase64 || !imageFile) {
            setError('Please upload an image first.');
            return;
        }

        setGeneratedVideoUrl(null);
        setError(null);
        setIsLoading(true);
        setLoadingMessage(LOADING_MESSAGES[0]);

        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const base64Data = imageBase64.split(',')[1];
            
            const selectedPrompt = PROMPTS.find(p => p.id === selectedPromptId);
            if (!selectedPrompt) {
                throw new Error("Invalid prompt selected.");
            }
            const fullPrompt = `${BASE_PROMPT} ${selectedPrompt.prompt}`;

            let operation = await ai.models.generateVideos({
                model: 'veo-3.1-fast-generate-preview',
                prompt: fullPrompt,
                image: {
                    imageBytes: base64Data,
                    mimeType: imageFile.type,
                },
                config: {
                    numberOfVideos: 1,
                    resolution: '720p',
                    aspectRatio: aspectRatio,
                }
            });

            while (!operation.done) {
                await new Promise(resolve => setTimeout(resolve, 10000));
                operation = await ai.operations.getVideosOperation({ operation: operation });
            }

            if (operation.error) {
                throw new Error(operation.error.message || 'Video generation failed during operation.');
            }

            const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
            if (!downloadLink) {
                throw new Error('Could not retrieve video download link.');
            }
            
            const videoResponse = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
            if (!videoResponse.ok) {
                throw new Error(`Failed to download video: ${videoResponse.statusText}`);
            }

            const videoBlob = await videoResponse.blob();
            const videoUrl = URL.createObjectURL(videoBlob);
            setGeneratedVideoUrl(videoUrl);

        } catch (e: any) {
            console.error(e);
            // FIX: Coerce potential non-string error messages to string to prevent type errors.
            const errorMessage = String(e.message || 'An unknown error occurred.');
            if (errorMessage.includes('Requested entity was not found')) {
                setError('Your API Key is invalid. Please select a valid API Key to continue.');
                setApiKeySelected(false);
            } else {
                setError(errorMessage);
            }
        } finally {
            setIsLoading(false);
        }
    }, [imageBase64, imageFile, aspectRatio, selectedPromptId]);

    const renderContent = () => {
        if (apiKeySelected === null) {
            return <div className="text-white">Checking API Key...</div>;
        }

        if (!apiKeySelected) {
            return <ApiKeySelectorComponent onSelectKey={handleSelectKey} />;
        }

        return (
            <div className="w-full flex flex-col items-center space-y-8">
                <div className="w-full max-w-2xl bg-gray-800/50 border border-gray-700 rounded-xl p-6 md:p-8 space-y-6 shadow-2xl">
                    <div>
                        <h2 className="text-xl font-bold tracking-tight text-white">Video Configuration</h2>
                        <p className="mt-1 text-sm text-gray-400">Upload a starting image and choose a story for your video.</p>
                    </div>

                    <ImageUploaderComponent imageBase64={imageBase64} onFileChange={handleFileChange} />
                    
                    <div>
                        <label className="text-base font-medium text-white">Choose a Scenario</label>
                        <fieldset className="mt-2 space-y-3">
                            <legend className="sr-only">Choose a Scenario</legend>
                            {PROMPTS.map((prompt) => (
                                <div
                                    key={prompt.id}
                                    className={`relative flex items-start p-4 rounded-lg border transition-colors duration-200 cursor-pointer ${selectedPromptId === prompt.id ? 'bg-indigo-900/50 border-indigo-500' : 'bg-gray-900/50 border-gray-700 hover:border-gray-500'}`}
                                    onClick={() => setSelectedPromptId(prompt.id)}
                                >
                                    <div className="flex h-6 items-center">
                                        <input
                                            id={prompt.id}
                                            name="prompt-selection"
                                            type="radio"
                                            checked={selectedPromptId === prompt.id}
                                            onChange={() => setSelectedPromptId(prompt.id)}
                                            className="h-4 w-4 border-gray-600 bg-gray-700 text-indigo-600 focus:ring-indigo-600 focus:ring-offset-gray-800"
                                        />
                                    </div>
                                    <div className="ml-3 text-sm leading-6">
                                        <label htmlFor={prompt.id} className="font-medium text-white cursor-pointer">
                                            {prompt.title}
                                        </label>
                                        <p className="text-gray-400">{prompt.description}</p>
                                    </div>
                                </div>
                            ))}
                        </fieldset>
                    </div>
                    
                    <div>
                        <label className="text-base font-medium text-white">Aspect Ratio</label>
                        <fieldset className="mt-2">
                            <legend className="sr-only">Aspect Ratio</legend>
                            <div className="flex items-center space-x-4">
                                {(['16:9', '9:16'] as AspectRatio[]).map((ratio) => (
                                    <div key={ratio} className="flex items-center">
                                        <input
                                            id={ratio}
                                            name="aspect-ratio"
                                            type="radio"
                                            value={ratio}
                                            checked={aspectRatio === ratio}
                                            onChange={() => setAspectRatio(ratio)}
                                            className="h-4 w-4 border-gray-600 bg-gray-700 text-indigo-600 focus:ring-indigo-600 focus:ring-offset-gray-800"
                                        />
                                        <label htmlFor={ratio} className="ml-3 block text-sm font-medium leading-6 text-gray-300">
                                            {ratio} {ratio === '16:9' ? '(Landscape)' : '(Portrait)'}
                                        </label>
                                    </div>
                                ))}
                            </div>
                        </fieldset>
                    </div>

                    <button
                        onClick={handleGenerateVideo}
                        disabled={!imageBase64 || isLoading}
                        className="w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors duration-300"
                    >
                        {isLoading ? 'Generating...' : 'Generate Video'}
                    </button>
                </div>
                
                {error && (
                    <div className="w-full max-w-2xl bg-red-900/50 border border-red-500/50 text-red-300 p-4 rounded-lg text-center">
                        <p className="font-semibold">Error</p>
                        <p className="text-sm">{error}</p>
                    </div>
                )}
                
                {isLoading && <LoadingComponent message={loadingMessage} />}
                
                {generatedVideoUrl && <VideoResultComponent videoUrl={generatedVideoUrl} />}
            </div>
        );
    };

    return (
        <div className="bg-gray-900 text-white min-h-screen">
            <div className="container mx-auto px-4 py-8 md:py-16">
                <header className="text-center mb-12">
                    <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-indigo-400 to-purple-500">
                        Cinematic Cat Video Generator
                    </h1>
                    <p className="mt-4 max-w-3xl mx-auto text-lg text-gray-400">
                        Bring your feline friend to the big screen. Upload a photo, choose a story, and let Gemini's Veo model create a stunning video clip.
                    </p>
                </header>
                <main className="flex justify-center">
                    {renderContent()}
                </main>
            </div>
        </div>
    );
}