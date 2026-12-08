!function() {
    function e$5(e, t) {
        return "*" === t || (t instanceof RegExp ? t.test(e) : e.includes(t));
    }
    function n$8(n, r) {
        return "iframe" === n.delivery ? e$5(n.iframe.src, r) : function(t, n) {
            return e$5(t.url, n) || e$5(t.slug, n);
        }(n, r);
    }
    var t$9 = class {
        entries=[];
        set(e, t) {
            this.entries = this.entries.filter((t => !this.filtersEqual(t.filter, e))), this.entries.push({
                filter: e,
                consent: t
            });
        }
        getForExperience(t) {
            let n = [ ...this.entries ].reverse(), r = n.find((n => "*" !== n.filter && n$8(t, n.filter))), i = n.find((e => "*" === e.filter));
            return (r ?? i)?.consent ?? null;
        }
        reset() {
            this.entries = [];
        }
        get size() {
            return this.entries.length;
        }
        filtersEqual(e, t) {
            return e === t || e instanceof RegExp && t instanceof RegExp && e.source === t.source && e.flags === t.flags;
        }
    }, EventTarget = class {
        listeners={};
        addEventListener(event, cb, opts) {
            const set = this.listeners[event] ?? new Set;
            return this.listeners[event] = set, set.add(cb), opts?.signal && opts.signal.addEventListener("abort", (() => {
                this.removeEventListener(event, cb);
            }), {
                once: !0
            }), this;
        }
        removeEventListener(event, cb) {
            return this.listeners[event]?.delete(cb), this;
        }
        dispatchEvent(event, ...data) {
            let ok = !0;
            for (const cb of this.listeners[event] ?? []) ok = !1 !== cb(...data) && ok;
            return ok;
        }
        unbindAllListeners() {
            this.listeners = {};
        }
    }, i$1 = class {
        eventTarget=new EventTarget;
        experiences=new Set;
        cookieComplianceCache=new t$9;
        addEventListener(e, t) {
            this.eventTarget.addEventListener(e, t);
        }
        removeEventListener(e, t) {
            this.eventTarget.removeEventListener(e, t);
        }
        addExperience(e) {
            this.experiences.add(e);
            let t = this.cookieComplianceCache.getForExperience(e);
            return t && e.setCookieConsent(t).catch((e => {
                console.error("[Ceros Embed SDK] Failed to apply cached cookie consent", e);
            })), this.eventTarget.dispatchEvent("experience.added", {
                experience: e
            }), e;
        }
        removeExperienceForEmbedContainer(e) {
            for (let t of this.experiences) if (t.embed === e) return this.removeExperience(t), 
            t;
        }
        removeExperience(e) {
            this.experiences.delete(e) && this.eventTarget.dispatchEvent("experience.removed", {
                experience: e
            });
        }
        dispatchAnalyticsEvent(t, n) {
            let r = this.experienceForIframe(t);
            r && (this.emitAnalyticsEvent(r, n), function(n, r) {
                let i = {
                    detail: {
                        experience: n.toJSON(),
                        analyticsEvent: r
                    },
                    bubbles: !1,
                    cancelable: !1
                };
                window.dispatchEvent(new CustomEvent("flex.analytics.event", i)), window.dispatchEvent(new CustomEvent("ceros.analytics.event", i));
            }(r, n));
        }
        experienceForIframe(e) {
            for (let t of this.experiences) if ("iframe" === t.delivery && t.iframe === e) return t;
        }
        emitAnalyticsEvent(e, t) {
            this.experiences.has(e) && this.eventTarget.dispatchEvent("analytics.event", {
                experience: e,
                analyticsEvent: t
            });
        }
        setCookieConsent(e, n) {
            this.cookieComplianceCache.set(e, n);
            for (let r of this.experiences) n$8(r, e) && r.setCookieConsent(n).catch((e => {
                console.error("[Ceros Embed SDK] Failed to set cookie consent for experience", r.url, e);
            }));
        }
        resetCookieCompliance() {
            this.cookieComplianceCache.reset();
        }
    }, t$8 = class {
        manager;
        constructor(e) {
            this.manager = e;
        }
        on(e, t) {
            return this.manager.addEventListener(e, t), () => {
                this.manager.removeEventListener(e, t);
            };
        }
        onExperience(t, n, r) {
            let i = n => {
                n$8(n.experience, t) && r(n);
            };
            return this.manager.addEventListener(n, i), () => {
                this.manager.removeEventListener(n, i);
            };
        }
        setCookieConsent(e, t) {
            this.manager.setCookieConsent(e, t);
        }
        resetCookieCompliance() {
            this.manager.resetCookieCompliance();
        }
    }, n$7 = "__flexEmbedPage";
    var t$7 = e => "number" == typeof e && Number.isFinite(e) && e > 0, PenpalError_default = class extends Error {
        code;
        constructor(code, message) {
            super(message), this.name = "PenpalError", this.code = code;
        }
    }, serializeError = error => ({
        name: error.name,
        message: error.message,
        stack: error.stack,
        penpalCode: error instanceof PenpalError_default ? error.code : void 0
    }), brand = Symbol("Reply"), Reply_default = class {
        value;
        transferables;
        #brand=brand;
        constructor(value, options) {
            this.value = value, this.transferables = options?.transferables;
        }
    }, isObject = value => "object" == typeof value && null !== value, isFunction = value => "function" == typeof value, isSynMessage = message => "SYN" === message.type, isAck1Message = message => "ACK1" === message.type, isAck2Message = message => "ACK2" === message.type, isCallMessage = message => "CALL" === message.type, isReplyMessage = message => "REPLY" === message.type, extractMethodPathsFromMethods = (methods, currentPath = []) => {
        const methodPaths = [];
        for (const key of Object.keys(methods)) {
            const value = methods[key];
            isFunction(value) ? methodPaths.push([ ...currentPath, key ]) : isObject(value) && methodPaths.push(...extractMethodPathsFromMethods(value, [ ...currentPath, key ]));
        }
        return methodPaths;
    }, formatMethodPath = methodPath => methodPath.join("."), createErrorReplyMessage = (channel, callId, error) => ({
        namespace: "penpal",
        channel: channel,
        type: "REPLY",
        callId: callId,
        isError: !0,
        ...error instanceof Error ? {
            value: serializeError(error),
            isSerializedErrorInstance: !0
        } : {
            value: error
        }
    }), connectCallHandler_default = (messenger, methods, channel, log) => {
        let isDestroyed = !1;
        const handleMessage = async message => {
            if (isDestroyed) return;
            if (!isCallMessage(message)) return;
            log?.(`Received ${formatMethodPath(message.methodPath)}() call`, message);
            const {methodPath: methodPath, args: args, id: callId} = message;
            let replyMessage, transferables;
            try {
                const method = ((methodPath, methods) => {
                    const result = methodPath.reduce(((acc, pathSegment) => isObject(acc) ? acc[pathSegment] : void 0), methods);
                    return isFunction(result) ? result : void 0;
                })(methodPath, methods);
                if (!method) throw new PenpalError_default("METHOD_NOT_FOUND", `Method \`${formatMethodPath(methodPath)}\` is not found.`);
                let value = await method(...args);
                value instanceof Reply_default && (transferables = value.transferables, value = await value.value), 
                replyMessage = {
                    namespace: "penpal",
                    channel: channel,
                    type: "REPLY",
                    callId: callId,
                    value: value
                };
            } catch (error) {
                replyMessage = createErrorReplyMessage(channel, callId, error);
            }
            if (!isDestroyed) try {
                log?.(`Sending ${formatMethodPath(methodPath)}() reply`, replyMessage), messenger.sendMessage(replyMessage, transferables);
            } catch (error) {
                throw "DataCloneError" === error.name && (replyMessage = createErrorReplyMessage(channel, callId, error), 
                log?.(`Sending ${formatMethodPath(methodPath)}() reply`, replyMessage), messenger.sendMessage(replyMessage)), 
                error;
            }
        };
        return messenger.addMessageHandler(handleMessage), () => {
            isDestroyed = !0, messenger.removeMessageHandler(handleMessage);
        };
    }, generateId_default = crypto.randomUUID?.bind(crypto) ?? (() => new Array(4).fill(0).map((() => Math.floor(Math.random() * Number.MAX_SAFE_INTEGER).toString(16))).join("-")), brand2 = Symbol("CallOptions"), CallOptions_default = class {
        transferables;
        timeout;
        #brand=brand2;
        constructor(options) {
            this.transferables = options?.transferables, this.timeout = options?.timeout;
        }
    }, methodsToTreatAsNative = new Set([ "apply", "call", "bind" ]), createRemoteProxy = (callback, log, path = []) => new Proxy(path.length ? () => {} : Object.create(null), {
        get(target, prop) {
            if ("then" !== prop) return path.length && methodsToTreatAsNative.has(prop) ? Reflect.get(target, prop) : createRemoteProxy(callback, log, [ ...path, prop ]);
        },
        apply: (target, _thisArg, args) => callback(path, args)
    }), getDestroyedConnectionMethodCallError = methodPath => new PenpalError_default("CONNECTION_DESTROYED", `Method call ${formatMethodPath(methodPath)}() failed due to destroyed connection`), connectRemoteProxy_default = (messenger, channel, log) => {
        let isDestroyed = !1;
        const replyHandlers = new Map, handleMessage = message => {
            if (!isReplyMessage(message)) return;
            const {callId: callId, value: value, isError: isError, isSerializedErrorInstance: isSerializedErrorInstance} = message, replyHandler = replyHandlers.get(callId);
            replyHandler && (replyHandlers.delete(callId), log?.(`Received ${formatMethodPath(replyHandler.methodPath)}() call`, message), 
            isError ? replyHandler.reject(isSerializedErrorInstance ? (({name: name, message: message, stack: stack, penpalCode: penpalCode}) => {
                const deserializedError = penpalCode ? new PenpalError_default(penpalCode, message) : new Error(message);
                return deserializedError.name = name, deserializedError.stack = stack, deserializedError;
            })(value) : value) : replyHandler.resolve(value));
        };
        messenger.addMessageHandler(handleMessage);
        return {
            remoteProxy: createRemoteProxy(((methodPath, args) => {
                if (isDestroyed) throw getDestroyedConnectionMethodCallError(methodPath);
                const callId = generateId_default(), lastArg = args[args.length - 1], lastArgIsOptions = lastArg instanceof CallOptions_default, {timeout: timeout, transferables: transferables} = lastArgIsOptions ? lastArg : {}, argsWithoutOptions = lastArgIsOptions ? args.slice(0, -1) : args;
                return new Promise(((resolve, reject) => {
                    const timeoutId = void 0 !== timeout ? window.setTimeout((() => {
                        replyHandlers.delete(callId), reject(new PenpalError_default("METHOD_CALL_TIMEOUT", `Method call ${formatMethodPath(methodPath)}() timed out after ${timeout}ms`));
                    }), timeout) : void 0;
                    replyHandlers.set(callId, {
                        methodPath: methodPath,
                        resolve: resolve,
                        reject: reject,
                        timeoutId: timeoutId
                    });
                    try {
                        const callMessage = {
                            namespace: "penpal",
                            channel: channel,
                            type: "CALL",
                            id: callId,
                            methodPath: methodPath,
                            args: argsWithoutOptions
                        };
                        log?.(`Sending ${formatMethodPath(methodPath)}() call`, callMessage), messenger.sendMessage(callMessage, transferables);
                    } catch (error) {
                        reject(new PenpalError_default("TRANSMISSION_FAILED", error.message));
                    }
                }));
            }), log),
            destroy: () => {
                isDestroyed = !0, messenger.removeMessageHandler(handleMessage);
                for (const {methodPath: methodPath, reject: reject, timeoutId: timeoutId} of replyHandlers.values()) clearTimeout(timeoutId), 
                reject(getDestroyedConnectionMethodCallError(methodPath));
                replyHandlers.clear();
            }
        };
    }, getPromiseWithResolvers_default = () => {
        let resolve, reject;
        return {
            promise: new Promise(((res, rej) => {
                resolve = res, reject = rej;
            })),
            resolve: resolve,
            reject: reject
        };
    }, downgradeMethodPath = methodPath => methodPath.join("."), getUnexpectedMessageError = message => new PenpalError_default("TRANSMISSION_FAILED", `Unexpected message to translate: ${(message => {
        try {
            return JSON.stringify(message);
        } catch (_) {
            return String(message);
        }
    })(message)}`), shakeHands_default = ({messenger: messenger, methods: methods, timeout: timeout, channel: channel, log: log}) => {
        const participantId = generateId_default();
        let remoteParticipantId;
        const destroyHandlers = [];
        let isComplete = !1;
        const methodPaths = extractMethodPathsFromMethods(methods), {promise: promise, resolve: resolve, reject: reject} = getPromiseWithResolvers_default(), timeoutId = void 0 !== timeout ? setTimeout((() => {
            reject(new PenpalError_default("CONNECTION_TIMEOUT", `Connection timed out after ${timeout}ms`));
        }), timeout) : void 0, destroy = () => {
            for (const destroyHandler of destroyHandlers) destroyHandler();
        }, connectCallHandlerAndMethodProxies = () => {
            if (isComplete) return;
            destroyHandlers.push(connectCallHandler_default(messenger, methods, channel, log));
            const {remoteProxy: remoteProxy, destroy: destroyMethodProxies} = connectRemoteProxy_default(messenger, channel, log);
            destroyHandlers.push(destroyMethodProxies), clearTimeout(timeoutId), isComplete = !0, 
            resolve({
                remoteProxy: remoteProxy,
                destroy: destroy
            });
        }, sendSynMessage = () => {
            const synMessage = {
                namespace: "penpal",
                type: "SYN",
                channel: channel,
                participantId: participantId
            };
            log?.("Sending handshake SYN", synMessage);
            try {
                messenger.sendMessage(synMessage);
            } catch (error) {
                reject(new PenpalError_default("TRANSMISSION_FAILED", error.message));
            }
        }, handleMessage = message => {
            isSynMessage(message) && (message => {
                if (log?.("Received handshake SYN", message), message.participantId === remoteParticipantId && "deprecated-penpal" !== remoteParticipantId) return;
                if (remoteParticipantId = message.participantId, sendSynMessage(), !(participantId > remoteParticipantId || "deprecated-penpal" === remoteParticipantId)) return;
                const ack1Message = {
                    namespace: "penpal",
                    channel: channel,
                    type: "ACK1",
                    methodPaths: methodPaths
                };
                log?.("Sending handshake ACK1", ack1Message);
                try {
                    messenger.sendMessage(ack1Message);
                } catch (error) {
                    return void reject(new PenpalError_default("TRANSMISSION_FAILED", error.message));
                }
            })(message), isAck1Message(message) && (message => {
                log?.("Received handshake ACK1", message);
                const ack2Message = {
                    namespace: "penpal",
                    channel: channel,
                    type: "ACK2"
                };
                log?.("Sending handshake ACK2", ack2Message);
                try {
                    messenger.sendMessage(ack2Message);
                } catch (error) {
                    return void reject(new PenpalError_default("TRANSMISSION_FAILED", error.message));
                }
                connectCallHandlerAndMethodProxies();
            })(message), isAck2Message(message) && (message => {
                log?.("Received handshake ACK2", message), connectCallHandlerAndMethodProxies();
            })(message);
        };
        return messenger.addMessageHandler(handleMessage), destroyHandlers.push((() => messenger.removeMessageHandler(handleMessage))), 
        sendSynMessage(), promise;
    }, once_default = fn => {
        let result, isCalled = !1;
        return (...args) => (isCalled || (isCalled = !0, result = fn(...args)), result);
    }, usedMessengers = new WeakSet, connect_default = ({messenger: messenger, methods: methods = {}, timeout: timeout, channel: channel, log: log}) => {
        if (!messenger) throw new PenpalError_default("INVALID_ARGUMENT", "messenger must be defined");
        if (usedMessengers.has(messenger)) throw new PenpalError_default("INVALID_ARGUMENT", "A messenger can only be used for a single connection");
        usedMessengers.add(messenger);
        const connectionDestroyedHandlers = [ messenger.destroy ], destroyConnection = once_default((notifyOtherParticipant => {
            if (notifyOtherParticipant) {
                const destroyMessage = {
                    namespace: "penpal",
                    channel: channel,
                    type: "DESTROY"
                };
                try {
                    messenger.sendMessage(destroyMessage);
                } catch (_) {}
            }
            for (const connectionDestroyedHandler of connectionDestroyedHandlers) connectionDestroyedHandler();
            log?.("Connection destroyed");
        })), validateReceivedMessage = data => (data => isObject(data) && "penpal" === data.namespace)(data) && data.channel === channel;
        return {
            promise: (async () => {
                try {
                    messenger.initialize({
                        log: log,
                        validateReceivedMessage: validateReceivedMessage
                    }), messenger.addMessageHandler((message => {
                        (message => "DESTROY" === message.type)(message) && destroyConnection(!1);
                    }));
                    const {remoteProxy: remoteProxy, destroy: destroy} = await shakeHands_default({
                        messenger: messenger,
                        methods: methods,
                        timeout: timeout,
                        channel: channel,
                        log: log
                    });
                    return connectionDestroyedHandlers.push(destroy), remoteProxy;
                } catch (error) {
                    throw destroyConnection(!0), error;
                }
            })(),
            destroy: () => {
                destroyConnection(!0);
            }
        };
    }, WindowMessenger_default = class {
        #remoteWindow;
        #allowedOrigins;
        #log;
        #validateReceivedMessage;
        #concreteRemoteOrigin;
        #messageCallbacks=new Set;
        #port;
        #isChildUsingDeprecatedProtocol=!1;
        constructor({remoteWindow: remoteWindow, allowedOrigins: allowedOrigins}) {
            if (!remoteWindow) throw new PenpalError_default("INVALID_ARGUMENT", "remoteWindow must be defined");
            this.#remoteWindow = remoteWindow, this.#allowedOrigins = allowedOrigins?.length ? allowedOrigins : [ window.origin ];
        }
        initialize=({log: log, validateReceivedMessage: validateReceivedMessage}) => {
            this.#log = log, this.#validateReceivedMessage = validateReceivedMessage, window.addEventListener("message", this.#handleMessageFromRemoteWindow);
        };
        sendMessage=(message, transferables) => {
            if (isSynMessage(message)) {
                const originForSending = this.#getOriginForSendingMessage(message);
                this.#remoteWindow.postMessage(message, {
                    targetOrigin: originForSending,
                    transfer: transferables
                });
            } else if (isAck1Message(message) || this.#isChildUsingDeprecatedProtocol) {
                const payload = this.#isChildUsingDeprecatedProtocol ? (message => {
                    if (isAck1Message(message)) return {
                        penpal: "synAck",
                        methodNames: message.methodPaths.map(downgradeMethodPath)
                    };
                    if (isCallMessage(message)) return {
                        penpal: "call",
                        id: message.id,
                        methodName: downgradeMethodPath(message.methodPath),
                        args: message.args
                    };
                    if (isReplyMessage(message)) return message.isError ? {
                        penpal: "reply",
                        id: message.callId,
                        resolution: "rejected",
                        ...message.isSerializedErrorInstance ? {
                            returnValue: message.value,
                            returnValueIsError: !0
                        } : {
                            returnValue: message.value
                        }
                    } : {
                        penpal: "reply",
                        id: message.callId,
                        resolution: "fulfilled",
                        returnValue: message.value
                    };
                    throw getUnexpectedMessageError(message);
                })(message) : message, originForSending = this.#getOriginForSendingMessage(message);
                this.#remoteWindow.postMessage(payload, {
                    targetOrigin: originForSending,
                    transfer: transferables
                });
            } else if (isAck2Message(message)) {
                const {port1: port1, port2: port2} = new MessageChannel;
                this.#port = port1, port1.addEventListener("message", this.#handleMessageFromPort), 
                port1.start();
                const transferablesToSend = [ port2, ...transferables || [] ], originForSending = this.#getOriginForSendingMessage(message);
                this.#remoteWindow.postMessage(message, {
                    targetOrigin: originForSending,
                    transfer: transferablesToSend
                });
            } else {
                if (!this.#port) throw new PenpalError_default("TRANSMISSION_FAILED", "Cannot send message because the MessagePort is not connected");
                this.#port.postMessage(message, {
                    transfer: transferables
                });
            }
        };
        addMessageHandler=callback => {
            this.#messageCallbacks.add(callback);
        };
        removeMessageHandler=callback => {
            this.#messageCallbacks.delete(callback);
        };
        destroy=() => {
            window.removeEventListener("message", this.#handleMessageFromRemoteWindow), this.#destroyPort(), 
            this.#messageCallbacks.clear();
        };
        #isAllowedOrigin=origin => this.#allowedOrigins.some((allowedOrigin => allowedOrigin instanceof RegExp ? allowedOrigin.test(origin) : allowedOrigin === origin || "*" === allowedOrigin));
        #getOriginForSendingMessage=message => {
            if (isSynMessage(message)) return "*";
            if (!this.#concreteRemoteOrigin) throw new PenpalError_default("TRANSMISSION_FAILED", "Cannot send message because the remote origin is not established");
            return "null" === this.#concreteRemoteOrigin && this.#allowedOrigins.includes("*") ? "*" : this.#concreteRemoteOrigin;
        };
        #destroyPort=() => {
            this.#port?.removeEventListener("message", this.#handleMessageFromPort), this.#port?.close(), 
            this.#port = void 0;
        };
        #handleMessageFromRemoteWindow=({source: source, origin: origin, ports: ports, data: data}) => {
            if (source === this.#remoteWindow) {
                if ((data => isObject(data) && "penpal" in data)(data)) {
                    this.#log?.("Please upgrade the child window to the latest version of Penpal."), 
                    this.#isChildUsingDeprecatedProtocol = !0;
                    try {
                        data = (message => {
                            if ("syn" === message.penpal) return {
                                namespace: "penpal",
                                channel: void 0,
                                type: "SYN",
                                participantId: "deprecated-penpal"
                            };
                            if ("ack" === message.penpal) return {
                                namespace: "penpal",
                                channel: void 0,
                                type: "ACK2"
                            };
                            if ("call" === message.penpal) return {
                                namespace: "penpal",
                                channel: void 0,
                                type: "CALL",
                                id: message.id,
                                methodPath: (methodPath = message.methodName, methodPath.split(".")),
                                args: message.args
                            };
                            var methodPath;
                            if ("reply" === message.penpal) return "fulfilled" === message.resolution ? {
                                namespace: "penpal",
                                channel: void 0,
                                type: "REPLY",
                                callId: message.id,
                                value: message.returnValue
                            } : {
                                namespace: "penpal",
                                channel: void 0,
                                type: "REPLY",
                                callId: message.id,
                                isError: !0,
                                ...message.returnValueIsError ? {
                                    value: message.returnValue,
                                    isSerializedErrorInstance: !0
                                } : {
                                    value: message.returnValue
                                }
                            };
                            throw getUnexpectedMessageError(message);
                        })(data);
                    } catch (error) {
                        return void this.#log?.(`Failed to translate deprecated message: ${error.message}`);
                    }
                }
                if (this.#validateReceivedMessage?.(data)) if (this.#isAllowedOrigin(origin)) {
                    if (isSynMessage(data) && (this.#destroyPort(), this.#concreteRemoteOrigin = origin), 
                    isAck2Message(data) && !this.#isChildUsingDeprecatedProtocol) {
                        if (this.#port = ports[0], !this.#port) return void this.#log?.("Ignoring ACK2 because it did not include a MessagePort");
                        this.#port.addEventListener("message", this.#handleMessageFromPort), this.#port.start();
                    }
                    for (const callback of this.#messageCallbacks) callback(data);
                } else this.#log?.(`Received a message from origin \`${origin}\` which did not match allowed origins \`[${this.#allowedOrigins.join(", ")}]\``);
            }
        };
        #handleMessageFromPort=({data: data}) => {
            if (this.#validateReceivedMessage?.(data)) for (const callback of this.#messageCallbacks) callback(data);
        };
    }, t$6 = (t, n) => {
        if (!t.contentWindow) throw Error("iframe has no contentWindow");
        if (r$2.has(t)) throw Error("Messenger already initialized");
        let i = ((n, r, i) => {
            let a = new WindowMessenger_default({
                remoteWindow: n,
                allowedOrigins: [ i ?? "*" ]
            }), o = connect_default({
                messenger: a,
                methods: r
            });
            return o.promise.then((() => console.log("Messenger connection ready", n))), o.promise.catch(console.error), 
            o.promise;
        })(t.contentWindow, n, new URL(t.src).origin);
        return r$2.set(t, i), i;
    }, n$4 = e => {
        let t = r$2.get(e);
        if (!t) throw Error("Messenger never initialized");
        return t;
    }, r$2 = new Map, t$5 = e => (console.log("host received message", e), `host acknowledges message at ${Date.now()}`);
    globalThis.sendTestMessage = t => {
        let n = document.querySelectorAll("[data-ceros-experience] iframe");
        0 !== n.length ? n.forEach((async n => {
            try {
                console.log("host sending message to frame", n, t);
                let r = await (await n$4(n)).testToFrame(t);
                console.log("host received response:", r);
            } catch (e) {
                console.error(e);
            }
        })) : console.log("no iframes found");
    };
    var n$3 = {
        top: 0,
        bottom: 0
    }, a$1 = globalThis;
    a$1.viewportClip ||= {
        clip: n$3,
        event: new EventTarget
    };
    var c$1 = (t, r) => {
        let i = n$3, a = (document.scrollingElement ?? document.body).clientHeight, o = function(callback) {
            let scheduled = !1;
            const tick = () => {
                scheduled = !1, callback();
            };
            return () => {
                scheduled || (scheduled = !0, requestAnimationFrame(tick));
            };
        }((() => {
            let e = t.getBoundingClientRect(), n = {
                top: -e.top,
                bottom: e.bottom - a
            };
            (i.top !== n.top || i.bottom !== n.bottom) && (i = n, r(i));
        })), s = () => {
            a = (document.scrollingElement ?? document.body).clientHeight, o();
        }, c = new ResizeObserver(o);
        c.observe(t), window.addEventListener("scroll", o, {
            capture: !0,
            passive: !0
        }), window.addEventListener("resize", s);
        let l = !1;
        return {
            get current() {
                return i;
            },
            destroy: () => {
                l || (l = !0, c.disconnect(), window.removeEventListener("scroll", o, {
                    capture: !0
                }), window.removeEventListener("resize", s));
            }
        };
    };
    function once(func) {
        let cache, called = !1;
        return function(...args) {
            return called || (called = !0, cache = func(...args)), cache;
        };
    }
    var i = (t, r) => {
        let u, d, i = once((n => {
            n$4(t).then((e => e.nonViewportClip({
                type: "top",
                url: window.location.href,
                y: n
            }))).catch(console.error);
        })), a = once(((n, r) => {
            n$4(t).then((e => e.nonViewportClip({
                type: "bottom",
                url: window.location.href,
                y: n,
                viewportHeight: r
            }))).catch(console.error);
        })), c = [ 1, .99, .95, 0 ], l = r, f = () => {
            u?.disconnect(), d?.disconnect();
            let n = `${l}px 0px 0px 0px`;
            u = new IntersectionObserver((([e]) => {
                (e => {
                    let t = e.intersectionRect.top;
                    e.intersectionRatio > 0 && e.boundingClientRect.top !== t && 0 !== t && i(t);
                })(e);
            }), {
                scrollMargin: `0px 0px ${l}px 0px`,
                threshold: c
            }), d = new IntersectionObserver((([e]) => {
                ((e, t) => {
                    let n = e.intersectionRect.bottom;
                    e.intersectionRatio > 0 && e.boundingClientRect.bottom !== n && n !== t && a(n, t);
                })(e, l);
            }), {
                scrollMargin: n,
                threshold: c
            }), u.observe(t), d.observe(t);
        };
        return f(), e => {
            l = e, f();
        };
    }, e$4 = {
        width: [ "data-flex-width", "data-embed-width" ],
        height: [ "data-flex-height", "data-embed-height" ],
        title: [ "data-flex-title", "data-embed-title", "data-title" ]
    }, t$4 = (t, n) => {
        for (let r of e$4[n]) {
            let e = t.getAttribute(r);
            if (null !== e) return e;
        }
        return null;
    }, t$3 = t => {
        let n = t$4(t, "height");
        return !n || "auto" === n;
    }, s$1 = class extends Error {
        embed;
        constructor(e, t) {
            super(t ?? "Failed to create iframe"), this.name = "IframeCreateError", this.embed = e;
        }
    }, c = class {
        embeds=new Set;
        initializedEmbedFrames=new Map;
        bootedEmbeds=new Set;
        fullHeightFrames=new Map;
        lastSizeSentAt=new Map;
        observer=null;
        callbacks;
        constructor(e) {
            this.callbacks = e || {}, this.observer = new MutationObserver((e => {
                this.onMutation(e);
            }));
        }
        init() {
            window.addEventListener("message", this.handleEarlySizeMessage), this.gatherAndInitEmbeds(), 
            this.observer?.observe(document.body, {
                childList: !0,
                subtree: !0
            });
        }
        onMutation(e) {
            for (let t of e) "childList" === t.type && this.gatherAndInitEmbeds();
        }
        gatherAndInitEmbeds() {
            let e = this.embeds, t = new Set(Array.from(document.querySelectorAll("[data-ceros-experience]")));
            for (let n of e) t.has(n) || (this.initializedEmbedFrames.delete(n), this.bootedEmbeds.delete(n), 
            this.fullHeightFrames.delete(n), this.lastSizeSentAt.delete(n), this.callbacks.onIframeRemoved?.(n));
            for (let e of t) this.initEmbed(e);
            this.embeds = t;
        }
        initEmbed(e) {
            if (this.initializedEmbedFrames.has(e)) return;
            this.initializedEmbedFrames.set(e, "initializing"), this.callbacks.onIframeInitializing?.(e);
            let o = (s => {
                let c = document.createElement("iframe"), l = s.getAttribute("data-ceros-experience"), u = t$4(s, "height"), d = t$4(s, "width"), f = t$4(s, "title");
                if (!l) return;
                f && (c.title = f);
                let p = new URL(l, window.location.href);
                p.searchParams.set("embed", "true"), p.searchParams.set("embed-version", "1");
                let m = t$3(s);
                return m && p.searchParams.set("embed-scroll-mode", "full-height"), "disabled" === s.dataset.cerosAnalytics && p.searchParams.set("ceros-analytics", "disabled"), 
                c.src = p.toString(), c.setAttribute("allow", "fullscreen"), c.style.border = "none", 
                c.style.margin = "0", c.style.padding = "0", c.style.overflow = "hidden", c.style.backgroundColor = "transparent", 
                c.style.width = "100%", m ? c.style.aspectRatio = "1/1" : c.style.height = "100%", 
                d && (s.style.width = d), u && (s.style.height = u), s.style.overflowY = "auto", 
                s.style.lineHeight = "0", s.appendChild(c), c;
            })(e);
            if (o) t$3(e) && this.fullHeightFrames.set(e, o), this.callbacks.onIframeFound?.(o, e), 
            (() => {
                try {
                    let a = t$6(o, {
                        testToHost: t$5,
                        experienceResized: t$3(e) ? t => this.handleFullHeightExperienceResized(o, e, t) : () => {},
                        analyticsEvent: t => this.handleAnalyticsEvent(o, e, t),
                        googleAnalyticsEvent: t => this.handleGoogleAnalyticsEvent(o, e, t),
                        googleTagManagerEvent: t => this.handleGoogleTagManagerEvent(o, e, t),
                        universalAnalyticsEvent: t => this.handleUniversalAnalyticsEvent(o, e, t),
                        scrollTo: t => this.handleScrollTo(e, t),
                        frameBooted: () => this.handleFrameBooted(e)
                    });
                    (n => {
                        c$1(n, (t => {
                            (async () => {
                                await (await n$4(n)).clip(t);
                            })().catch(console.error);
                        }));
                        let r = (document.scrollingElement ?? document.body).clientHeight, a = i(n, r);
                        window.addEventListener("resize", (() => {
                            let e = (document.scrollingElement ?? document.body).clientHeight;
                            a(e);
                        }));
                    })(o), this.initializedEmbedFrames.set(e, "initialized"), this.callbacks.onIframeInitialized?.(o, e, a);
                } catch (t) {
                    this.initializedEmbedFrames.set(e, "error");
                    let n = t instanceof Error ? t : Error("Failed to initialize iframe", {
                        cause: t
                    });
                    throw this.callbacks.onIframeError?.({
                        error: n,
                        embed: e,
                        iframe: o
                    }), t;
                }
            })(), o.addEventListener("error", (t => {
                console.error("Error loading embed frame", e, t), this.initializedEmbedFrames.set(e, "error");
                let n = Error("Failed to load iframe", {
                    cause: t
                });
                this.callbacks.onIframeError?.({
                    error: n,
                    embed: e,
                    iframe: o
                });
            })); else {
                console.error("Error creating iframe", e), this.initializedEmbedFrames.set(e, "error");
                let t = new s$1(e);
                this.callbacks.onIframeError?.({
                    error: t,
                    embed: e
                });
            }
        }
        handleFrameBooted(e) {
            this.bootedEmbeds.has(e) ? this.handleScrollTo(e, {
                top: 0,
                behavior: "instant"
            }) : this.bootedEmbeds.add(e);
        }
        handleFullHeightExperienceResized(e, t, n) {
            if (void 0 !== n.sentAt) {
                let e = this.lastSizeSentAt.get(t);
                if (void 0 !== e && n.sentAt < e) return;
                this.lastSizeSentAt.set(t, n.sentAt);
            }
            if ("aspectRatio" in n) {
                let t = `${n.aspectRatio.toFixed(8)}`;
                e.style.setProperty("aspect-ratio", t);
            } else {
                let t = `${n.height}px`;
                e.style.setProperty("height", t), e.style.removeProperty("aspect-ratio");
            }
            this.callbacks.onExperienceResized?.(e, t, n);
        }
        handleEarlySizeMessage=t => {
            if (t.source && (e => {
                if ("object" != typeof e || !e) return !1;
                let n = e;
                return !("ceros-flex:early-size" !== n.type || "sentAt" in n && !t$7(n.sentAt)) && t$7("aspectRatio" in n ? n.aspectRatio : n.height);
            })(t.data)) for (let [e, n] of this.fullHeightFrames) if (n.contentWindow === t.source) {
                let {type: r, ...i} = t.data;
                return void this.handleFullHeightExperienceResized(n, e, i);
            }
        };
        handleAnalyticsEvent(e, t, n) {
            this.callbacks.onAnalyticsEvent?.(e, t, n);
        }
        handleGoogleAnalyticsEvent(e, t, n) {
            console.debug("[Ceros Embed SDK - EmbedsObserver] Received GA passthrough message from iframe", {
                iframeSrc: e.src,
                embedId: t.dataset.cerosExperience,
                eventName: n.event?.name,
                eventAction: n.event?.parameters?.event_action
            }), this.callbacks.onGoogleAnalyticsEvent?.(e, t, n);
        }
        handleGoogleTagManagerEvent(e, t, n) {
            console.debug("[Ceros Embed SDK - EmbedsObserver] Received GTM passthrough message from iframe", {
                iframeSrc: e.src,
                embedId: t.dataset.cerosExperience,
                eventName: n.gtmEvent?.event,
                cerosAction: n.gtmEvent?.cerosAction
            }), this.callbacks.onGoogleTagManagerEvent?.(e, t, n);
        }
        handleUniversalAnalyticsEvent(e, t, n) {
            console.debug("[Ceros Embed SDK - EmbedsObserver] Received universal analytics message from iframe", {
                iframeSrc: e.src,
                embedId: t.dataset.cerosExperience,
                eventType: n.eventType
            }), this.callbacks.onUniversalAnalyticsEvent?.(e, t, n);
        }
        findScrollContainer(e) {
            let t = e.parentElement, n = document.scrollingElement;
            for (;t; ) {
                if (t === n || t === document.documentElement) return null;
                let {overflowY: e} = getComputedStyle(t);
                if (("auto" === e || "scroll" === e) && t.scrollHeight > t.clientHeight) return t;
                t = t.parentElement;
            }
            return null;
        }
        handleScrollTo(e, t) {
            let n = Math.max(e.scrollHeight - e.clientHeight, 0), r = Math.min(Math.max(t.top, 0), n), i = t.top - r;
            n > 0 && e.scrollTo({
                top: r,
                behavior: t.behavior
            });
            let a = this.findScrollContainer(e);
            if (a) {
                let n = e.getBoundingClientRect().top - a.getBoundingClientRect().top + a.scrollTop;
                a.scrollTo({
                    top: n + i,
                    behavior: t.behavior
                });
            } else {
                let n = e.getBoundingClientRect().top + window.scrollY;
                window.scrollTo({
                    top: n + i,
                    behavior: t.behavior
                });
            }
        }
    }, e$2 = class {
        iframe;
        embed;
        messenger;
        delivery="iframe";
        constructor(e, t, n) {
            this.iframe = e, this.embed = t, this.messenger = n;
        }
        get url() {
            return this.iframe.src;
        }
        async setCookieConsent(e) {
            await this.messenger.setCookieConsent({
                consent: e
            });
        }
        toJSON() {
            return {
                url: this.url
            };
        }
    }, e$1 = "[Ceros Embed SDK - GA Passthrough]";
    function n$1(n) {
        console.debug(`${e$1} Received GA passthrough event from iframe`, {
            eventName: n.event?.name,
            eventParameters: n.event?.parameters,
            settings: n.settings
        });
        let r = function() {
            if (typeof window > "u") return console.debug(`${e$1} window is undefined - not in browser context`), 
            null;
            let t = window.gtag;
            return "function" == typeof t ? (console.debug(`${e$1} gtag function found on parent window`), 
            t) : (console.debug(`${e$1} gtag not found on window (typeof: ${typeof t})`), null);
        }();
        if (r) try {
            let {event: t} = n;
            console.debug(`${e$1} Forwarding event to gtag`, {
                command: "event",
                eventName: t.name,
                parameters: t.parameters
            }), r("event", t.name, t.parameters), console.debug(`${e$1} Successfully forwarded event to gtag`, {
                eventName: t.name,
                eventAction: t.parameters.event_action,
                eventCategory: t.parameters.event_category,
                eventLabel: t.parameters.event_label
            });
        } catch (t) {
            console.warn(`${e$1} Failed to forward GA event to parent window gtag function:`, t);
        } else console.debug(`${e$1} No gtag on parent page - Google Analytics event discarded`, {
            payload: n
        });
    }
    var e = "[Ceros Embed SDK - GTM Passthrough]";
    function n(n) {
        console.debug(`${e} Received GTM passthrough event from iframe`, {
            eventName: n.gtmEvent?.event,
            cerosAction: n.gtmEvent?.cerosAction,
            cerosCategory: n.gtmEvent?.cerosCategory,
            settings: n.settings
        });
        let r = function() {
            if (typeof window > "u") return console.debug(`${e} window is undefined - not in browser context`), 
            null;
            let t = window.dataLayer;
            return Array.isArray(t) ? (console.debug(`${e} dataLayer found on parent window`), 
            t) : (console.debug(`${e} dataLayer not found on window (typeof: ${typeof t})`), 
            null);
        }();
        if (r) try {
            let {gtmEvent: t} = n;
            console.debug(`${e} Pushing event to dataLayer`, {
                event: t.event,
                cerosAction: t.cerosAction,
                cerosCategory: t.cerosCategory,
                cerosLabel: t.cerosLabel
            }), r.push(t), console.debug(`${e} Successfully pushed event to dataLayer`, {
                eventName: t.event,
                cerosAction: t.cerosAction,
                cerosCategory: t.cerosCategory,
                cerosLabel: t.cerosLabel
            });
        } catch (t) {
            console.warn(`${e} Failed to push GTM event to parent window dataLayer:`, t);
        } else console.debug(`${e} No dataLayer on parent page - GTM event discarded`, {
            payload: n
        });
    }
    var o = "__flexEmbedIframesObserved";
    (() => {
        let s = window;
        if (s[o]) return void console.warn("FlexEmbedSdk already initialized, skipping initialization");
        s[o] = !0;
        let {manager: c$2} = function() {
            let r = window, i = r[n$7];
            if (i) return i;
            let a = new i$1, o = {
                manager: a,
                sdk: new t$8(a)
            };
            return r[n$7] = o, window.flexEmbedSdk = o.sdk, document.dispatchEvent(new CustomEvent("flexEmbedSdkAvailable", {
                detail: {
                    flexEmbedSdk: o.sdk
                }
            })), o;
        }(), l = new c({
            onIframeInitialized: (e, t, r) => {
                r.then((r => {
                    let i = new e$2(e, t, r);
                    c$2.addExperience(i);
                }));
            },
            onIframeRemoved: e => {
                c$2.removeExperienceForEmbedContainer(e);
            },
            onIframeError: e => {
                console.error("Embed iframe error", e);
            },
            onAnalyticsEvent: (e, t, n) => {
                c$2.dispatchAnalyticsEvent(e, n);
            },
            onGoogleAnalyticsEvent: (e, t, n) => {
                console.debug("[Ceros Embed SDK] GA passthrough event callback triggered", {
                    eventName: n.event?.name,
                    eventCategory: n.event?.parameters?.event_category
                }), n$1(n);
            },
            onGoogleTagManagerEvent: (e, t, n$10) => {
                console.debug("[Ceros Embed SDK] GTM passthrough event callback triggered", {
                    eventName: n$10.gtmEvent?.event,
                    cerosAction: n$10.gtmEvent?.cerosAction
                }), n(n$10);
            },
            onUniversalAnalyticsEvent: (e, t, n) => {
                let r = {
                    detail: n
                };
                document.body.dispatchEvent(new CustomEvent("ceros-analytics-event", r)), window.dispatchEvent(new CustomEvent("ceros-analytics-event", r));
            }
        });
        var readyState, target, eventName, callback;
        readyState = [ "interactive", "complete" ], target = document, eventName = "DOMContentLoaded", 
        callback = () => {
            l.init();
        }, ("string" == typeof readyState ? document.readyState === readyState : readyState.includes(document.readyState)) ? callback() : target.addEventListener(eventName, callback);
    })();
}();