import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { LiveKitRoom, VideoConference } from '@livekit/components-react';
import '@livekit/components-styles';
import { joinWithToken } from '../api';

export default function GuestJoin() {
    const { token: inviteToken } = useParams<{ token: string }>();
    const [lkToken, setLkToken] = useState('');
    const [wsUrl, setWsUrl] = useState('');
    const [name, setName] = useState('');
    const [joined, setJoined] = useState(false);

    const handleJoin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name || !inviteToken) return;

        try {
            const data = await joinWithToken(inviteToken!, name);
            setLkToken(data.token);
            let ws = data.ws_url;
            if (ws.includes("localhost")) {
                ws = ws.replace("localhost", window.location.hostname);
            }
            setWsUrl(ws);
            setJoined(true);
        } catch (err) {
            alert("Failed to join. Invalid token?");
        }
    };

    if (joined && lkToken) {
        return (
            <div className="h-screen bg-slate-950 text-white flex flex-col">
                <LiveKitRoom
                    video={true}
                    audio={true}
                    token={lkToken}
                    serverUrl={wsUrl}
                    data-lk-theme="default"
                    style={{ height: '100%' }}
                >
                    <VideoConference />
                </LiveKitRoom>
            </div>
        );
    }

    return (
        <div className="h-screen flex items-center justify-center bg-slate-950 text-white">
            <div className="bg-slate-900 p-8 rounded-lg border border-slate-800 w-full max-w-md">
                <h2 className="text-2xl font-bold mb-6 text-center">Join Broadcast</h2>
                {(!window.isSecureContext && window.location.hostname !== "localhost") && (
                    <div className="mb-6 bg-yellow-900/80 p-4 rounded text-white text-sm">
                        <h3 className="font-bold mb-1">⚠️ Connection Warning</h3>
                        <p>
                            You are connecting via an insecure IP ({window.location.hostname}).
                            Your browser may block Camera/Microphone access.
                        </p>
                        <p className="mt-2">
                            To fix, please enable <b>"Insecure origins treated as secure"</b> in your browser settings (`chrome://flags` or `edge://flags`).
                        </p>
                    </div>
                )}
                <form onSubmit={handleJoin} className="flex flex-col gap-4">
                    <div>
                        <label className="block text-sm text-slate-400 mb-1">Display Name</label>
                        <input
                            type="text"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            className="w-full px-4 py-2 bg-slate-800 border border-slate-700 rounded text-white"
                            placeholder="John Doe"
                            required
                        />
                    </div>
                    <button type="submit" className="bg-blue-600 hover:bg-blue-500 py-2 rounded font-bold mt-2">
                        Join Room
                    </button>
                </form>
            </div>
        </div>
    );
}
