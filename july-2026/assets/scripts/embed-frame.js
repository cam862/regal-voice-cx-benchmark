
!function(){try{var e="undefined"!=typeof window?window:"undefined"!=typeof global?global:"undefined"!=typeof globalThis?globalThis:"undefined"!=typeof self?self:{},n=(new e.Error).stack;n&&(e._sentryDebugIds=e._sentryDebugIds||{},e._sentryDebugIds[n]="508c94fa-cd70-5080-a600-5b354d0ca67c")}catch(e){}}();
!function() {
    var t$3, PenpalError_default = class extends Error {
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
        const remoteProxy = createRemoteProxy(((methodPath, args) => {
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
        }), log);
        return {
            remoteProxy: remoteProxy,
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
    }, n$6 = n => {
        if (t$3) throw Error("Messenger already initialized");
        return t$3 = ((n, r, i) => {
            let a = new WindowMessenger_default({
                remoteWindow: n,
                allowedOrigins: [ i ?? "*" ]
            }), o = connect_default({
                messenger: a,
                methods: r
            });
            return o.promise.then((() => console.log("Messenger connection ready", n))), o.promise.catch(console.error), 
            o.promise;
        })(window.parent, n), t$3;
    }, t$2 = e => (console.log("frame received message", e), `frame acknowledges message at ${Date.now()}`);
    globalThis.sendTestMessage = async t => {
        try {
            console.log("frame sending message", t);
            let n = await (await (() => {
                if (!t$3) throw Error("Messenger never initialized");
                return t$3;
            })()).testToHost(t);
            console.log("frame received response:", n);
        } catch (e) {
            console.error(e);
        }
    };
    function debounce(func, debounceMs, {signal: signal, edges: edges} = {}) {
        let pendingThis, pendingArgs = null;
        const leading = null != edges && edges.includes("leading"), trailing = null == edges || edges.includes("trailing"), invoke = () => {
            null !== pendingArgs && (func.apply(pendingThis, pendingArgs), pendingThis = void 0, 
            pendingArgs = null);
        };
        let timeoutId = null;
        const schedule = () => {
            null != timeoutId && clearTimeout(timeoutId), timeoutId = setTimeout((() => {
                timeoutId = null, trailing && invoke(), cancel();
            }), debounceMs);
        }, cancel = () => {
            null !== timeoutId && (clearTimeout(timeoutId), timeoutId = null), pendingThis = void 0, 
            pendingArgs = null;
        }, debounced = function(...args) {
            if (signal?.aborted) return;
            pendingThis = this, pendingArgs = args;
            const isFirstCall = null == timeoutId;
            schedule(), leading && isFirstCall && invoke();
        };
        return debounced.schedule = schedule, debounced.cancel = cancel, debounced.flush = () => {
            invoke();
        }, signal?.addEventListener("abort", cancel, {
            once: !0
        }), debounced;
    }
    var i = async (t, n, r) => {
        if (!t.pageContainer) return;
        let i = (({width: t, height: n}, r) => {
            if (!t || !n) return null;
            let i = performance.timeOrigin + performance.now();
            return "fluid" === r ? {
                height: n,
                sentAt: i
            } : {
                aspectRatio: (value = t / n, precision = 8, Math.round(value * 10 ** precision) / 10 ** precision),
                sentAt: i
            };
            var value, precision;
        })(t.pageContainer.getBoundingClientRect(), r);
        i && await n.experienceResized(i);
    }, a$1 = async e => {
        let a = debounce(((t, n) => i(t, e, n)), 50, {
            edges: [ "leading", "trailing" ]
        }), o = () => {
            let e = document.querySelector("ceros-experience-viewer"), t = document.querySelector("ceros-experience-viewer cml-page");
            return e && t ? {
                experience: e,
                page: t
            } : null;
        }, s = e => {
            a(e.page, e.experience.responsiveMode), ((e, t, n) => {
                if (!e.pageContainer) return () => {};
                let r = new ResizeObserver((() => t(e, n)));
                r.observe(e.pageContainer);
            })(e.page, a, e.experience.responsiveMode);
        };
        document.addEventListener("DOMContentLoaded", (() => {
            let e = o();
            if (!e) throw Error("Experience or page not found");
            s(e);
        }), {
            once: !0
        }), window.addEventListener("load", (() => {
            let e = o();
            e && a(e.page, e.experience.responsiveMode);
        }), {
            once: !0
        });
        let c = o();
        c && s(c);
    }, a = globalThis;
    a.viewportClip ||= {
        clip: {
            top: 0,
            bottom: 0
        },
        event: new class {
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
        }
    };
    var n$3 = e => {
        (e => {
            a.viewportClip && (a.viewportClip.clip = e, a.viewportClip.event.dispatchEvent("change", e));
        })(e);
    }, r$2 = t$4 => {
        ((e, t) => {
            window.flexEmbedWarningHandler?.(e, t);
        })("Embed was clipped by a container other than viewport", t$4);
    };
    const SCROLLABLE_OVERFLOW = new Set([ "auto", "scroll" ]), isScrollContainer = element => element instanceof HTMLElement && SCROLLABLE_OVERFLOW.has(getComputedStyle(element).overflowY) && element.scrollHeight > element.clientHeight, flatTreeParent = element => {
        if (element.assignedSlot) return element.assignedSlot;
        if (element.parentElement) return element.parentElement;
        const root = element.getRootNode();
        return root instanceof ShadowRoot ? root.host : null;
    };
    var r = (r, {anchorId: i, top: a, behavior: o}) => {
        let s = ((e, t) => {
            let n = e.composedPath()[0], r = n instanceof Node ? n.getRootNode() : document;
            return r instanceof Document || r instanceof ShadowRoot ? r.getElementById(t) : null;
        })(r, i), c = s ? (element => {
            const containers = [];
            for (let node = flatTreeParent(element); node; node = flatTreeParent(node)) isScrollContainer(node) && containers.push(node);
            return containers;
        })(s) : [];
        c.length ? ((containers, top, behavior) => {
            let targetTop = top;
            for (const container of containers) {
                const rect = container.getBoundingClientRect(), layoutPerVisualPx = rect.height ? container.offsetHeight / rect.height : 1;
                container.scrollTo({
                    top: container.scrollTop + (targetTop - rect.top) * layoutPerVisualPx,
                    behavior: behavior
                }), targetTop = rect.top;
            }
        })(c, a - window.scrollY, o) : window.scrollTo({
            top: a,
            behavior: o
        });
    };
    const DEBUG_BUILD = "undefined" == typeof __SENTRY_DEBUG__ || __SENTRY_DEBUG__, GLOBAL_OBJ = globalThis;
    function getMainCarrier() {
        return getSentryCarrier(GLOBAL_OBJ), GLOBAL_OBJ;
    }
    function getSentryCarrier(carrier) {
        const __SENTRY__ = carrier.__SENTRY__ = carrier.__SENTRY__ || {};
        return __SENTRY__.version = __SENTRY__.version || "10.22.0", __SENTRY__["10.22.0"] = __SENTRY__["10.22.0"] || {};
    }
    function getGlobalSingleton(name, creator, obj = GLOBAL_OBJ) {
        const __SENTRY__ = obj.__SENTRY__ = obj.__SENTRY__ || {}, carrier = __SENTRY__["10.22.0"] = __SENTRY__["10.22.0"] || {};
        return carrier[name] || (carrier[name] = creator());
    }
    const originalConsoleMethods = {};
    function isEnabled() {
        return _getLoggerSettings().enabled;
    }
    function _maybeLog(level, ...args) {
        DEBUG_BUILD && isEnabled() && function(callback) {
            if (!("console" in GLOBAL_OBJ)) return callback();
            const console = GLOBAL_OBJ.console, wrappedFuncs = {}, wrappedLevels = Object.keys(originalConsoleMethods);
            wrappedLevels.forEach((level => {
                const originalConsoleMethod = originalConsoleMethods[level];
                wrappedFuncs[level] = console[level], console[level] = originalConsoleMethod;
            }));
            try {
                return callback();
            } finally {
                wrappedLevels.forEach((level => {
                    console[level] = wrappedFuncs[level];
                }));
            }
        }((() => {
            GLOBAL_OBJ.console[level](`Sentry Logger [${level}]:`, ...args);
        }));
    }
    function _getLoggerSettings() {
        return DEBUG_BUILD ? getGlobalSingleton("loggerSettings", (() => ({
            enabled: !1
        }))) : {
            enabled: !1
        };
    }
    const debug = {
        enable: function() {
            _getLoggerSettings().enabled = !0;
        },
        disable: function() {
            _getLoggerSettings().enabled = !1;
        },
        isEnabled: isEnabled,
        log: function(...args) {
            _maybeLog("log", ...args);
        },
        warn: function(...args) {
            _maybeLog("warn", ...args);
        },
        error: function(...args) {
            _maybeLog("error", ...args);
        }
    }, objectToString = Object.prototype.toString;
    function isPlainObject(wat) {
        return function(wat, className) {
            return objectToString.call(wat) === `[object ${className}]`;
        }(wat, "Object");
    }
    function truncate(str, max = 0) {
        return "string" != typeof str || 0 === max || str.length <= max ? str : `${str.slice(0, max)}...`;
    }
    let emptyUuid;
    function uuid4(crypto = function() {
        const gbl = GLOBAL_OBJ;
        return gbl.crypto || gbl.msCrypto;
    }()) {
        try {
            if (crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, "");
        } catch {}
        return emptyUuid || (emptyUuid = "10000000100040008000100000000000"), emptyUuid.replace(/[018]/g, (c => (c ^ (16 * Math.random() & 15) >> c / 4).toString(16)));
    }
    function dateTimestampInSeconds() {
        return Date.now() / 1e3;
    }
    let _cachedTimestampInSeconds;
    function timestampInSeconds() {
        return (_cachedTimestampInSeconds ?? (_cachedTimestampInSeconds = function() {
            const {performance: performance} = GLOBAL_OBJ;
            if (!performance?.now || !performance.timeOrigin) return dateTimestampInSeconds;
            const timeOrigin = performance.timeOrigin;
            return () => (timeOrigin + performance.now()) / 1e3;
        }()))();
    }
    function merge(initialObj, mergeObj, levels = 2) {
        if (!mergeObj || "object" != typeof mergeObj || levels <= 0) return mergeObj;
        if (initialObj && 0 === Object.keys(mergeObj).length) return initialObj;
        const output = {
            ...initialObj
        };
        for (const key in mergeObj) Object.prototype.hasOwnProperty.call(mergeObj, key) && (output[key] = merge(output[key], mergeObj[key], levels - 1));
        return output;
    }
    function generateTraceId() {
        return uuid4();
    }
    function _setSpanForScope(scope, span) {
        span ? function(obj, name, value) {
            try {
                Object.defineProperty(obj, name, {
                    value: value,
                    writable: !0,
                    configurable: !0
                });
            } catch {
                DEBUG_BUILD && debug.log(`Failed to add non-enumerable property "${name}" to object`, obj);
            }
        }(scope, "_sentrySpan", span) : delete scope._sentrySpan;
    }
    function _getSpanForScope(scope) {
        return scope._sentrySpan;
    }
    var Scope = class Scope {
        constructor() {
            this._notifyingListeners = !1, this._scopeListeners = [], this._eventProcessors = [], 
            this._breadcrumbs = [], this._attachments = [], this._user = {}, this._tags = {}, 
            this._extra = {}, this._contexts = {}, this._sdkProcessingMetadata = {}, this._propagationContext = {
                traceId: generateTraceId(),
                sampleRand: Math.random()
            };
        }
        clone() {
            const newScope = new Scope;
            return newScope._breadcrumbs = [ ...this._breadcrumbs ], newScope._tags = {
                ...this._tags
            }, newScope._extra = {
                ...this._extra
            }, newScope._contexts = {
                ...this._contexts
            }, this._contexts.flags && (newScope._contexts.flags = {
                values: [ ...this._contexts.flags.values ]
            }), newScope._user = this._user, newScope._level = this._level, newScope._session = this._session, 
            newScope._transactionName = this._transactionName, newScope._fingerprint = this._fingerprint, 
            newScope._eventProcessors = [ ...this._eventProcessors ], newScope._attachments = [ ...this._attachments ], 
            newScope._sdkProcessingMetadata = {
                ...this._sdkProcessingMetadata
            }, newScope._propagationContext = {
                ...this._propagationContext
            }, newScope._client = this._client, newScope._lastEventId = this._lastEventId, _setSpanForScope(newScope, _getSpanForScope(this)), 
            newScope;
        }
        setClient(client) {
            this._client = client;
        }
        setLastEventId(lastEventId) {
            this._lastEventId = lastEventId;
        }
        getClient() {
            return this._client;
        }
        lastEventId() {
            return this._lastEventId;
        }
        addScopeListener(callback) {
            this._scopeListeners.push(callback);
        }
        addEventProcessor(callback) {
            return this._eventProcessors.push(callback), this;
        }
        setUser(user) {
            return this._user = user || {
                email: void 0,
                id: void 0,
                ip_address: void 0,
                username: void 0
            }, this._session && function(session, context = {}) {
                if (context.user && (!session.ipAddress && context.user.ip_address && (session.ipAddress = context.user.ip_address), 
                session.did || context.did || (session.did = context.user.id || context.user.email || context.user.username)), 
                session.timestamp = context.timestamp || timestampInSeconds(), context.abnormal_mechanism && (session.abnormal_mechanism = context.abnormal_mechanism), 
                context.ignoreDuration && (session.ignoreDuration = context.ignoreDuration), context.sid && (session.sid = 32 === context.sid.length ? context.sid : uuid4()), 
                void 0 !== context.init && (session.init = context.init), !session.did && context.did && (session.did = `${context.did}`), 
                "number" == typeof context.started && (session.started = context.started), session.ignoreDuration) session.duration = void 0; else if ("number" == typeof context.duration) session.duration = context.duration; else {
                    const duration = session.timestamp - session.started;
                    session.duration = duration >= 0 ? duration : 0;
                }
                context.release && (session.release = context.release), context.environment && (session.environment = context.environment), 
                !session.ipAddress && context.ipAddress && (session.ipAddress = context.ipAddress), 
                !session.userAgent && context.userAgent && (session.userAgent = context.userAgent), 
                "number" == typeof context.errors && (session.errors = context.errors), context.status && (session.status = context.status);
            }(this._session, {
                user: user
            }), this._notifyScopeListeners(), this;
        }
        getUser() {
            return this._user;
        }
        setTags(tags) {
            return this._tags = {
                ...this._tags,
                ...tags
            }, this._notifyScopeListeners(), this;
        }
        setTag(key, value) {
            return this._tags = {
                ...this._tags,
                [key]: value
            }, this._notifyScopeListeners(), this;
        }
        setExtras(extras) {
            return this._extra = {
                ...this._extra,
                ...extras
            }, this._notifyScopeListeners(), this;
        }
        setExtra(key, extra) {
            return this._extra = {
                ...this._extra,
                [key]: extra
            }, this._notifyScopeListeners(), this;
        }
        setFingerprint(fingerprint) {
            return this._fingerprint = fingerprint, this._notifyScopeListeners(), this;
        }
        setLevel(level) {
            return this._level = level, this._notifyScopeListeners(), this;
        }
        setTransactionName(name) {
            return this._transactionName = name, this._notifyScopeListeners(), this;
        }
        setContext(key, context) {
            return null === context ? delete this._contexts[key] : this._contexts[key] = context, 
            this._notifyScopeListeners(), this;
        }
        setSession(session) {
            return session ? this._session = session : delete this._session, this._notifyScopeListeners(), 
            this;
        }
        getSession() {
            return this._session;
        }
        update(captureContext) {
            if (!captureContext) return this;
            const scopeToMerge = "function" == typeof captureContext ? captureContext(this) : captureContext, {tags: tags, extra: extra, user: user, contexts: contexts, level: level, fingerprint: fingerprint = [], propagationContext: propagationContext} = (scopeToMerge instanceof Scope ? scopeToMerge.getScopeData() : isPlainObject(scopeToMerge) ? captureContext : void 0) || {};
            return this._tags = {
                ...this._tags,
                ...tags
            }, this._extra = {
                ...this._extra,
                ...extra
            }, this._contexts = {
                ...this._contexts,
                ...contexts
            }, user && Object.keys(user).length && (this._user = user), level && (this._level = level), 
            fingerprint.length && (this._fingerprint = fingerprint), propagationContext && (this._propagationContext = propagationContext), 
            this;
        }
        clear() {
            return this._breadcrumbs = [], this._tags = {}, this._extra = {}, this._user = {}, 
            this._contexts = {}, this._level = void 0, this._transactionName = void 0, this._fingerprint = void 0, 
            this._session = void 0, _setSpanForScope(this, void 0), this._attachments = [], 
            this.setPropagationContext({
                traceId: generateTraceId(),
                sampleRand: Math.random()
            }), this._notifyScopeListeners(), this;
        }
        addBreadcrumb(breadcrumb, maxBreadcrumbs) {
            const maxCrumbs = "number" == typeof maxBreadcrumbs ? maxBreadcrumbs : 100;
            if (maxCrumbs <= 0) return this;
            const mergedBreadcrumb = {
                timestamp: dateTimestampInSeconds(),
                ...breadcrumb,
                message: breadcrumb.message ? truncate(breadcrumb.message, 2048) : breadcrumb.message
            };
            return this._breadcrumbs.push(mergedBreadcrumb), this._breadcrumbs.length > maxCrumbs && (this._breadcrumbs = this._breadcrumbs.slice(-maxCrumbs), 
            this._client?.recordDroppedEvent("buffer_overflow", "log_item")), this._notifyScopeListeners(), 
            this;
        }
        getLastBreadcrumb() {
            return this._breadcrumbs[this._breadcrumbs.length - 1];
        }
        clearBreadcrumbs() {
            return this._breadcrumbs = [], this._notifyScopeListeners(), this;
        }
        addAttachment(attachment) {
            return this._attachments.push(attachment), this;
        }
        clearAttachments() {
            return this._attachments = [], this;
        }
        getScopeData() {
            return {
                breadcrumbs: this._breadcrumbs,
                attachments: this._attachments,
                contexts: this._contexts,
                tags: this._tags,
                extra: this._extra,
                user: this._user,
                level: this._level,
                fingerprint: this._fingerprint || [],
                eventProcessors: this._eventProcessors,
                propagationContext: this._propagationContext,
                sdkProcessingMetadata: this._sdkProcessingMetadata,
                transactionName: this._transactionName,
                span: _getSpanForScope(this)
            };
        }
        setSDKProcessingMetadata(newData) {
            return this._sdkProcessingMetadata = merge(this._sdkProcessingMetadata, newData, 2), 
            this;
        }
        setPropagationContext(context) {
            return this._propagationContext = context, this;
        }
        getPropagationContext() {
            return this._propagationContext;
        }
        captureException(exception, hint) {
            const eventId = hint?.event_id || uuid4();
            if (!this._client) return DEBUG_BUILD && debug.warn("No client configured on scope - will not capture exception!"), 
            eventId;
            const syntheticException = new Error("Sentry syntheticException");
            return this._client.captureException(exception, {
                originalException: exception,
                syntheticException: syntheticException,
                ...hint,
                event_id: eventId
            }, this), eventId;
        }
        captureMessage(message, level, hint) {
            const eventId = hint?.event_id || uuid4();
            if (!this._client) return DEBUG_BUILD && debug.warn("No client configured on scope - will not capture message!"), 
            eventId;
            const syntheticException = new Error(message);
            return this._client.captureMessage(message, level, {
                originalException: message,
                syntheticException: syntheticException,
                ...hint,
                event_id: eventId
            }, this), eventId;
        }
        captureEvent(event, hint) {
            const eventId = hint?.event_id || uuid4();
            return this._client ? (this._client.captureEvent(event, {
                ...hint,
                event_id: eventId
            }, this), eventId) : (DEBUG_BUILD && debug.warn("No client configured on scope - will not capture event!"), 
            eventId);
        }
        _notifyScopeListeners() {
            this._notifyingListeners || (this._notifyingListeners = !0, this._scopeListeners.forEach((callback => {
                callback(this);
            })), this._notifyingListeners = !1);
        }
    };
    var AsyncContextStack = class {
        constructor(scope, isolationScope) {
            let assignedScope, assignedIsolationScope;
            assignedScope = scope || new Scope, assignedIsolationScope = isolationScope || new Scope, 
            this._stack = [ {
                scope: assignedScope
            } ], this._isolationScope = assignedIsolationScope;
        }
        withScope(callback) {
            const scope = this._pushScope();
            let maybePromiseResult;
            try {
                maybePromiseResult = callback(scope);
            } catch (e) {
                throw this._popScope(), e;
            }
            return wat = maybePromiseResult, Boolean(wat?.then && "function" == typeof wat.then) ? maybePromiseResult.then((res => (this._popScope(), 
            res)), (e => {
                throw this._popScope(), e;
            })) : (this._popScope(), maybePromiseResult);
            var wat;
        }
        getClient() {
            return this.getStackTop().client;
        }
        getScope() {
            return this.getStackTop().scope;
        }
        getIsolationScope() {
            return this._isolationScope;
        }
        getStackTop() {
            return this._stack[this._stack.length - 1];
        }
        _pushScope() {
            const scope = this.getScope().clone();
            return this._stack.push({
                client: this.getClient(),
                scope: scope
            }), scope;
        }
        _popScope() {
            return !(this._stack.length <= 1) && !!this._stack.pop();
        }
    };
    function getAsyncContextStack() {
        const sentry = getSentryCarrier(getMainCarrier());
        return sentry.stack = sentry.stack || new AsyncContextStack(getGlobalSingleton("defaultCurrentScope", (() => new Scope)), getGlobalSingleton("defaultIsolationScope", (() => new Scope)));
    }
    function withScope(callback) {
        return getAsyncContextStack().withScope(callback);
    }
    function withSetScope(scope, callback) {
        const stack = getAsyncContextStack();
        return stack.withScope((() => (stack.getStackTop().scope = scope, callback(scope))));
    }
    function withIsolationScope(callback) {
        return getAsyncContextStack().withScope((() => callback(getAsyncContextStack().getIsolationScope())));
    }
    function getAsyncContextStrategy(carrier) {
        const sentry = getSentryCarrier(carrier);
        return sentry.acs ? sentry.acs : {
            withIsolationScope: withIsolationScope,
            withScope: withScope,
            withSetScope: withSetScope,
            withSetIsolationScope: (_isolationScope, callback) => withIsolationScope(callback),
            getCurrentScope: () => getAsyncContextStack().getScope(),
            getIsolationScope: () => getAsyncContextStack().getIsolationScope()
        };
    }
    function parseEventHintOrCaptureContext(hint) {
        if (hint) return function(hint) {
            return hint instanceof Scope || "function" == typeof hint;
        }(hint) || function(hint) {
            return Object.keys(hint).some((key => captureContextKeys.includes(key)));
        }(hint) ? {
            captureContext: hint
        } : hint;
    }
    const captureContextKeys = [ "user", "level", "extra", "contexts", "tags", "fingerprint", "propagationContext" ];
    function captureException(exception, hint) {
        return getAsyncContextStrategy(getMainCarrier()).getCurrentScope().captureException(exception, parseEventHintOrCaptureContext(hint));
    }
    const set = ref => next => {
        const oldValue = ref.current;
        ref.current = next, ((ref, newValue, oldValue) => {
            newValue !== oldValue && ref._callbacks.forEach((callback => {
                try {
                    callback(newValue, oldValue);
                } catch (error) {
                    console.warn("ImmutableRef onChange callback error:", error);
                }
            }));
        })(ref, ref.current, oldValue);
    };
    function getCerosSharedServices() {
        const sharedServices = window.__cerosShared;
        if (!sharedServices) throw new Error("Ceros shared services not found on window. Ensure the main page script has loaded first.");
        return sharedServices;
    }
    (async ({onWarning: l, onCookieConsent: u}) => {
        (e => {
            if (window.flexEmbedWarningHandler) throw Error("Warning handler already registered");
            window.flexEmbedWarningHandler = e;
        })(l);
        let d = await n$6({
            testToFrame: t$2,
            clip: n$3,
            nonViewportClip: r$2,
            setCookieConsent: e => {
                u(e);
            }
        });
        d.frameBooted().catch(console.error);
        let f = "full-height" === new URLSearchParams(window.location.search).get("embed-scroll-mode");
        return f && await a$1(d), document.addEventListener("cml.navigation.scroll-to", (e => {
            let t = e.detail;
            if (function(e) {
                return "object" == typeof e && !!e && "anchorId" in e && "top" in e;
            }(t)) {
                if (f) return void d.scrollTo({
                    top: t.top,
                    behavior: t.behavior
                }).catch(console.error);
                e.preventDefault(), r(e, t);
            }
        })), d;
    })({
        onWarning: (msg, data) => captureException(msg, {
            level: "warning",
            extra: data
        }),
        onCookieConsent: payload => {
            const cookieConsentRef = getCerosSharedServices().cookieConsentRef;
            set(cookieConsentRef)({
                source: "host-sdk",
                consent: payload.consent
            });
        }
    }).then((messenger => {
        const frameMessengerRef = getCerosSharedServices().frameMessengerRef;
        set(frameMessengerRef)(messenger);
    })).catch((error => {
        console.error("Error initializing embed frame", error);
    }));
}();
//# debugId=508c94fa-cd70-5080-a600-5b354d0ca67c
