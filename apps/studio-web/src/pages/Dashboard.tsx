import { useEffect, useState } from 'react';
import { createBroadcast, listBroadcasts, type Broadcast } from '../api';
import { useNavigate } from 'react-router-dom';
import { Video, Plus, User } from 'lucide-react';

import { logger } from '../logger';

export default function Dashboard() {
    const [broadcasts, setBroadcasts] = useState<Broadcast[]>([]);
    const [title, setTitle] = useState('');
    const navigate = useNavigate();

    useEffect(() => {
        logger.view('Dashboard');
        loadBroadcasts();
    }, []);

    const loadBroadcasts = async () => {
        try {
            const data = await listBroadcasts();
            setBroadcasts(data);
        } catch (e) {
            // logged in api
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        logger.action('Dashboard', 'Create Clicked', { title });
        if (!title) {
            logger.action('Dashboard', 'Create Aborted: Empty Title');
            return;
        }
        try {
            const newBroadcast = await createBroadcast(title);
            setBroadcasts([...broadcasts, newBroadcast]);
            setTitle('');
        } catch (e) {
            // logged in api
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-white p-8">
            <div className="max-w-4xl mx-auto">
                <header className="mb-8 flex justify-between items-center">
                    <h1 className="text-3xl font-bold flex items-center gap-2">
                        <Video className="text-blue-500" /> SnCStudio
                    </h1>
                    <div className="flex items-center gap-2 text-slate-400">
                        <User size={20} /> Host
                    </div>
                </header>

                <div className="bg-slate-900 p-6 rounded-lg mb-8 border border-slate-800">
                    <h2 className="text-xl font-semibold mb-4">Create New Broadcast</h2>
                    <form onSubmit={handleCreate} className="flex gap-4">
                        <input
                            type="text"
                            value={title}
                            onChange={e => setTitle(e.target.value)}
                            placeholder="Enter broadcast title..."
                            className="flex-1 px-4 py-2 bg-slate-800 border border-slate-700 rounded text-white focus:outline-none focus:border-blue-500"
                        />
                        <button type="submit" className="bg-blue-600 hover:bg-blue-500 px-6 py-2 rounded font-medium flex items-center gap-2">
                            <Plus size={18} /> Create
                        </button>
                    </form>
                </div>

                <div className="grid gap-4">
                    {broadcasts.map(b => (
                        <div key={b.id} className="bg-slate-900 p-6 rounded-lg border border-slate-800 flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-bold">{b.title}</h3>
                                <p className="text-slate-500 text-sm mt-1">ID: {b.id}</p>
                                <span className="inline-block mt-2 px-2 py-1 bg-slate-800 text-xs rounded uppercase tracking-wider text-slate-400">{b.status}</span>
                            </div>
                            <button
                                onClick={() => navigate(`/studio/${b.id}`)}
                                className="bg-green-600 hover:bg-green-500 px-6 py-2 rounded font-medium"
                            >
                                Enter Studio
                            </button>
                        </div>
                    ))}
                    {broadcasts.length === 0 && (
                        <p className="text-center text-slate-500 py-12">No broadcasts yet. Create one above!</p>
                    )}
                </div>
            </div>
        </div>
    );
}
