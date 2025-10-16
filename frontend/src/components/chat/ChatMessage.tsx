import { Bot, User, Clock, CheckCircle, XCircle, Wrench } from 'lucide-react';
import { ChatMessage as ChatMessageType } from '../../types/chat';
import { formatDistanceToNow } from 'date-fns';

interface ChatMessageProps {
  message: ChatMessageType;
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ message }) => {
  const isUser = message.sender === 'user';
  const timestamp = new Date(message.timestamp);

  const getStatusIcon = () => {
    switch (message.status) {
      case 'sending':
        return <Clock className="w-3 h-3 text-gray-400 animate-pulse" />;
      case 'sent':
        return <CheckCircle className="w-3 h-3 text-green-500" />;
      case 'error':
        return <XCircle className="w-3 h-3 text-red-500" />;
      default:
        return null;
    }
  };

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}>
      {/* Avatar */}
      <div className={`flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
        isUser ? 'bg-primary-600' : 'bg-gray-600'
      }`}>
        {isUser ? (
          <User className="w-4 h-4 text-white" />
        ) : (
          <Bot className="w-4 h-4 text-white" />
        )}
      </div>

      {/* Message Content */}
      <div className={`flex-1 max-w-xs sm:max-w-md lg:max-w-lg ${isUser ? 'text-right' : 'text-left'}`}>
        <div className={`inline-block p-3 rounded-lg ${
          isUser 
            ? 'bg-primary-600 text-white' 
            : 'bg-white border border-gray-200 text-gray-900'
        }`}>
          <p className="text-sm whitespace-pre-wrap">{message.content}</p>
          
          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="mt-2 space-y-1">
              {message.attachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className={`text-xs p-2 rounded border ${
                    isUser 
                      ? 'bg-primary-700 border-primary-500' 
                      : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <span className="truncate">{attachment.filename}</span>
                    <span className="text-xs opacity-75">
                      ({(attachment.size / 1024).toFixed(1)} KB)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Tools Used */}
          {message.toolsUsed && message.toolsUsed.length > 0 && (
            <div className="mt-2 space-y-1">
              {message.toolsUsed.map((tool, index) => (
                <div
                  key={index}
                  className={`text-xs p-2 rounded border flex items-center gap-1 ${
                    isUser 
                      ? 'bg-primary-700 border-primary-500' 
                      : 'bg-blue-50 border-blue-200 text-blue-800'
                  }`}
                >
                  <Wrench className="w-3 h-3" />
                  <span>Used {tool.toolName}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Timestamp and Status */}
        <div className={`flex items-center gap-1 mt-1 text-xs text-gray-500 ${
          isUser ? 'justify-end' : 'justify-start'
        }`}>
          <span>{formatDistanceToNow(timestamp, { addSuffix: true })}</span>
          {isUser && getStatusIcon()}
        </div>
      </div>
    </div>
  );
};