
// Basic ESC/POS Command Implementation
export const ESC = {
    INIT: [0x1B, 0x40], // Initialize printer
    CUT: [0x1D, 0x56, 0x41, 0x10], // Cut paper
    TEXT_NORMAL: [0x1B, 0x21, 0x00], // Normal text
    TEXT_BOLD: [0x1B, 0x21, 0x08], // Bold text
    TEXT_BIG: [0x1B, 0x21, 0x30], // Double-height + Double-width
    ALIGN_LEFT: [0x1B, 0x61, 0x00],
    ALIGN_CENTER: [0x1B, 0x61, 0x01],
    ALIGN_RIGHT: [0x1B, 0x61, 0x02],
    LF: [0x0A] // Line feed
};

export class ThermalPrinter {
    device: USBDevice | null = null;
    endpoint: USBEndpoint | null = null;

    constructor(device: USBDevice) {
        this.device = device;
    }

    async connect(): Promise<void> {
        if (!this.device) throw new Error("No device provided");
        
        await this.device.open();
        
        if (this.device.configuration === null) {
            await this.device.selectConfiguration(1);
        }
        
        // Find the first interface with a bulk output endpoint
        // Thermal printers usually use the first interface
        await this.device.claimInterface(0);
        
        // Find endpoint
        const endpoints = this.device.configuration?.interfaces[0].alternate.endpoints;
        const outEndpoint = endpoints?.find(e => e.direction === 'out' && e.type === 'bulk');
        
        if (!outEndpoint) throw new Error("Printer endpoint not found");
        this.endpoint = outEndpoint;
    }

    async print(commands: Uint8Array): Promise<void> {
        if (!this.device || !this.endpoint) throw new Error("Printer not connected");
        
        await this.device.transferOut(this.endpoint.endpointNumber, commands);
    }

    async disconnect(): Promise<void> {
        if (this.device) {
            await this.device.close();
        }
    }
}

// Helper to encode text string to Uint8Array
export const encodeText = (text: string): Uint8Array => {
    const encoder = new TextEncoder();
    return encoder.encode(text);
};

// Builder to create print job
export const buildReceipt = (content: (Uint8Array | number[])[]): Uint8Array => {
    let totalLength = 0;
    content.forEach(chunk => {
        totalLength += chunk instanceof Uint8Array ? chunk.length : chunk.length;
    });
    
    const buffer = new Uint8Array(totalLength);
    let offset = 0;
    
    content.forEach(chunk => {
        if (chunk instanceof Uint8Array) {
            buffer.set(chunk, offset);
            offset += chunk.length;
        } else {
            buffer.set(new Uint8Array(chunk), offset);
            offset += chunk.length;
        }
    });
    
    return buffer;
};
