import { NextRequest, NextResponse } from "next/server";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ?? "";

async function forwardToBackend(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  if (!API_BASE_URL) {
    return NextResponse.json(
      {
        success: false,
        message: "Backend API URL (NEXT_PUBLIC_API_URL) is not configured.",
        error: { code: "API_NOT_CONFIGURED" },
      },
      { status: 503 }
    );
  }

  const { path } = await context.params;
  if (!Array.isArray(path) || path.length === 0 || path.some((seg) => seg === "..")) {
    return NextResponse.json(
      {
        success: false,
        message: "Invalid API proxy path.",
        error: { code: "INVALID_PATH" },
      },
      { status: 400 }
    );
  }

  const targetUrl = `${API_BASE_URL}/api/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;

  const forwardHeaders = new Headers();
  const acceptHeader = request.headers.get("accept");
  const contentTypeHeader = request.headers.get("content-type");
  const authorizationHeader = request.headers.get("authorization");

  forwardHeaders.set("Accept", acceptHeader || "application/json");
  if (contentTypeHeader) {
    forwardHeaders.set("Content-Type", contentTypeHeader);
  }
  if (authorizationHeader) {
    forwardHeaders.set("Authorization", authorizationHeader);
  }

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const bodyBuffer = hasBody ? await request.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers: forwardHeaders,
      body: hasBody && bodyBuffer && bodyBuffer.byteLength > 0 ? bodyBuffer : undefined,
      cache: "no-store",
    });

    const responseText = await upstream.text();
    const upstreamContentType =
      upstream.headers.get("content-type") ?? "application/json; charset=utf-8";

    return new NextResponse(responseText, {
      status: upstream.status,
      headers: {
        "Content-Type": upstreamContentType,
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message:
          "Unable to reach the QueueFlow server. Please check your connection and try again.",
        error: { code: "NETWORK_ERROR" },
      },
      { status: 503 }
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return forwardToBackend(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return forwardToBackend(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return forwardToBackend(request, context);
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return forwardToBackend(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return forwardToBackend(request, context);
}
