import { ChatProvider } from '../contexts/ChatContext';
import { ChatInterface } from '../components/chat/ChatInterface';

export const ChatPage: React.FC = () => {
  return (
    <ChatProvider>
      <div className="h-full flex flex-col">
        <div className="flex-shrink-0 pb-4">
          <h1 className="text-2xl font-bold text-gray-900">AI Assistant</h1>
          <p className="text-gray-600">
            Chat with SecureBot for intelligent security assistance
          </p>
        </div>
        
        <div className="flex-1 card overflow-hidden">
          <ChatInterface />
        </div>
      </div>
    </ChatProvider>
  );
};